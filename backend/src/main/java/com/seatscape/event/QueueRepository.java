package com.seatscape.event;

import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Hàng chờ của một suất. Suất nào có {@code max_inside} thì chỉ chừng đó người được chọn ghế cùng
 * lúc, ai tới sau thì xếp hàng.
 *
 * <p>Đang ở trong là còn thời gian chọn ghế, hoặc đang giữ ghế. Vì vậy hết thời gian chọn mà đã giữ
 * ghế thì vẫn trả tiền được, còn chưa giữ thì phải ra.
 *
 * <p>Không có ai đứng gọi tên. Trang chờ cứ vài giây hỏi một lần, và chính lần hỏi đó cho người hỏi
 * vào nếu đã tới lượt. Nhờ vậy không ai được gọi lúc đã đóng trang, rồi chiếm chỗ mà không dùng.
 */
@Repository
class QueueRepository {

  /** Số người đang ở trong suất {@code s}. */
  private static final String INSIDE =
      """
      (SELECT count(*) FROM (
         SELECT user_id FROM queue_entries
         WHERE session_id = s.id AND admitted_until > statement_timestamp()
         UNION
         SELECT held_by FROM session_seat_states
         WHERE session_id = s.id AND held_by IS NOT NULL) AS person)
      """;

  /** Đang chờ và trang chờ còn mở. */
  private static final String IS_WAITING =
      """
      admitted_until IS NULL AND seen_at > statement_timestamp() - :awayMs * interval '1 millisecond'
      """;

  private final JdbcClient jdbc;
  private final Duration stay;
  private final Duration away;

  QueueRepository(
      JdbcClient jdbc,
      @Value("${seatscape.queue.stay}") Duration stay,
      @Value("${seatscape.queue.away}") Duration away) {
    this.jdbc = jdbc;
    this.stay = stay;
    this.away = away;
  }

  /**
   * @param inside được chọn ghế ngay bây giờ
   * @param ahead còn mấy người đứng trước, không kể người đã đi vắng. Đã vào thì là 0.
   */
  record Turn(boolean inside, int ahead) {

    private static final Turn INSIDE = new Turn(true, 0);
  }

  /**
   * @param maxInside {@code null} là không có hàng chờ
   */
  record AdminQueue(
      long sessionId,
      String title,
      String venueName,
      Instant startsAt,
      Integer maxInside,
      int inside,
      int waiting) {}

  /**
   * Vào xếp hàng, hoặc hỏi lại xem tới lượt chưa. Hỏi lại bao nhiêu lần cũng giữ nguyên chỗ, còn đã
   * vào rồi hết thời gian thì xếp lại từ cuối. Suất không có hàng chờ thì ai cũng được vào.
   *
   * @return rỗng nếu không có suất này
   */
  @Transactional
  Optional<Turn> join(long sessionId, long userId) {
    record Door(Integer maxInside, boolean isHolding) {}
    Optional<Door> door =
        jdbc.sql(
                """
                SELECT CASE WHEN %s THEN s.max_inside END AS max_inside,
                       EXISTS (SELECT FROM session_seat_states
                               WHERE session_id = s.id AND held_by = :userId) AS is_holding
                FROM event_sessions s
                WHERE s.id = :sessionId
                """
                    .formatted(EventRepository.ON_SALE))
            .param("sessionId", sessionId)
            .param("userId", userId)
            .query((rs, rowNum) ->
                new Door(rs.getObject("max_inside", Integer.class), rs.getBoolean("is_holding")))
            .optional();
    return door.map(it ->
        it.maxInside() == null || it.isHolding()
            ? Turn.INSIDE
            : queueUp(sessionId, userId, it.maxInside()));
  }

  private Turn queueUp(long sessionId, long userId, int maxInside) {
    record Entry(long place, boolean isAdmitted) {}
    Entry mine =
        jdbc.sql(
                """
                INSERT INTO queue_entries AS mine (session_id, user_id)
                VALUES (:sessionId, :userId)
                ON CONFLICT (session_id, user_id) DO UPDATE
                SET seen_at = statement_timestamp(),
                    -- Đã vào và đã hết thời gian thì lấy chỗ mới ở cuối hàng.
                    place = CASE WHEN mine.admitted_until <= statement_timestamp()
                                 THEN excluded.place ELSE mine.place END,
                    admitted_until = CASE WHEN mine.admitted_until > statement_timestamp()
                                          THEN mine.admitted_until END
                RETURNING place, admitted_until IS NOT NULL AS is_admitted
                """)
            .param("sessionId", sessionId)
            .param("userId", userId)
            .query((rs, rowNum) -> new Entry(rs.getLong("place"), rs.getBoolean("is_admitted")))
            .single();
    if (mine.isAdmitted()) return Turn.INSIDE;

    // Trong phòng có trống hết thì cũng chưa tới lượt. Hầu hết các lần hỏi dừng ở đây, nên hàng dài
    // cũng không phải chờ khoá.
    int ahead = countAhead(sessionId, mine.place());
    if (ahead >= maxInside) return new Turn(false, ahead);

    // Từng người một qua cửa. Phải khoá trước rồi mới đếm bằng câu khác: đếm trong cùng câu thì vẫn
    // là số người lúc chưa khoá, và hai người cùng thấy còn đúng một chỗ.
    jdbc.sql("SELECT id FROM event_sessions WHERE id = :sessionId FOR NO KEY UPDATE")
        .param("sessionId", sessionId)
        .query(Long.class)
        .single();
    ahead = countAhead(sessionId, mine.place());
    if (ahead >= maxInside - countInside(sessionId)) return new Turn(false, ahead);
    jdbc.sql(
            """
            UPDATE queue_entries
            SET admitted_until = statement_timestamp() + :stayMs * interval '1 millisecond'
            WHERE session_id = :sessionId AND user_id = :userId
            """)
        .param("stayMs", stay.toMillis())
        .param("sessionId", sessionId)
        .param("userId", userId)
        .update();
    return Turn.INSIDE;
  }

  private int countAhead(long sessionId, long place) {
    return jdbc.sql(
            """
            SELECT count(*) FROM queue_entries
            WHERE session_id = :sessionId AND place < :place AND %s
            """
                .formatted(IS_WAITING))
        .param("sessionId", sessionId)
        .param("place", place)
        .param("awayMs", away.toMillis())
        .query(Integer.class)
        .single();
  }

  private int countInside(long sessionId) {
    return jdbc.sql("SELECT %s FROM event_sessions s WHERE s.id = :sessionId".formatted(INSIDE))
        .param("sessionId", sessionId)
        .query(Integer.class)
        .single();
  }

  /** Còn được chọn ghế bao nhiêu mili giây. Rỗng nếu chưa vào, hoặc đã hết thời gian. */
  Optional<Long> findMsLeft(long sessionId, long userId) {
    return jdbc.sql(
            """
            SELECT (extract(epoch FROM admitted_until - statement_timestamp()) * 1000)::bigint
            FROM queue_entries
            WHERE session_id = :sessionId AND user_id = :userId
              AND admitted_until > statement_timestamp()
            """)
        .param("sessionId", sessionId)
        .param("userId", userId)
        .query(Long.class)
        .optional();
  }

  /** Mua xong rồi thì nhường chỗ cho người sau. */
  @Transactional(propagation = Propagation.MANDATORY)
  void leave(long sessionId, long userId) {
    jdbc.sql(
            """
            UPDATE queue_entries SET admitted_until = statement_timestamp()
            WHERE session_id = :sessionId AND user_id = :userId
              AND admitted_until > statement_timestamp()
            """)
        .param("sessionId", sessionId)
        .param("userId", userId)
        .update();
  }

  /** Các suất còn mở bán, suất gần nhất lên trước. */
  List<AdminQueue> findForAdmin() {
    return jdbc.sql(
            """
            SELECT s.id, e.title, v.name AS venue_name, s.starts_at, s.max_inside,
                   CASE WHEN s.max_inside IS NULL THEN 0 ELSE %s END AS inside,
                   CASE WHEN s.max_inside IS NULL THEN 0 ELSE
                     (SELECT count(*) FROM queue_entries WHERE session_id = s.id AND %s)
                   END AS waiting
            FROM event_sessions s
            JOIN events e ON e.id = s.event_id
            JOIN venues v ON v.id = s.venue_id
            WHERE %s
            ORDER BY s.starts_at, s.id
            """
                .formatted(INSIDE, IS_WAITING, EventRepository.ON_SALE))
        .param("awayMs", away.toMillis())
        .query((rs, rowNum) ->
            new AdminQueue(
                rs.getLong("id"),
                rs.getString("title"),
                rs.getString("venue_name"),
                rs.getObject("starts_at", OffsetDateTime.class).toInstant(),
                rs.getObject("max_inside", Integer.class),
                rs.getInt("inside"),
                rs.getInt("waiting")))
        .list();
  }

  /**
   * Bật, tắt hàng chờ hoặc đổi số người được vào. Bật lại sau khi tắt thì là hàng mới, chỗ của lần
   * trước không còn tính. Bớt số người thì không ai đang ở trong bị đuổi ra.
   *
   * @param maxInside {@code null} là tắt
   * @return {@code false} nếu không có suất này hoặc suất đã ngừng bán
   */
  @Transactional
  boolean setMaxInside(long sessionId, Integer maxInside) {
    // Xoá hàng cũ trước rồi mới đụng tới dòng của suất, cùng thứ tự khoá với lúc xếp hàng.
    jdbc.sql(
            """
            DELETE FROM queue_entries
            WHERE session_id = (SELECT id FROM event_sessions
                                WHERE id = :sessionId AND max_inside IS NULL)
            """)
        .param("sessionId", sessionId)
        .update();
    return jdbc.sql(
                "UPDATE event_sessions s SET max_inside = :maxInside::integer WHERE s.id = :sessionId AND "
                    + EventRepository.ON_SALE)
            .param("maxInside", maxInside)
            .param("sessionId", sessionId)
            .update()
        == 1;
  }
}
