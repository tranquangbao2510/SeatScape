package com.seatscape.event;

import java.time.Duration;
import java.time.Instant;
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
 *
 * <p>Suất hẹn giờ mở bán thì vào hàng trước được. Ai tới trước giờ đó đều bốc thăm một số âm, nên
 * tới sớm hay muộn không hơn gì nhau, và đều đứng trước người tới sau giờ mở bán.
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
   * @param ahead còn mấy người đứng trước, không kể người đã đi vắng. Đã vào hoặc chưa mở bán thì
   *     là 0.
   * @param opensInMs chưa tới giờ mở bán thì còn bao nhiêu mili giây, không thì {@code null}
   */
  record Turn(boolean inside, int ahead, Long opensInMs) {

    private static final Turn INSIDE = new Turn(true, 0, null);

    private static Turn waiting(int ahead) {
      return new Turn(false, ahead, null);
    }
  }

  /**
   * @param opensAt giờ mở bán, {@code null} nếu đang bán
   * @param maxInside {@code null} là không có hàng chờ
   */
  record AdminQueue(
      long sessionId,
      String title,
      String venueName,
      Instant startsAt,
      Instant opensAt,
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
    record Door(Integer maxInside, Long opensInMs, boolean isHolding) {}
    Optional<Door> door =
        jdbc.sql(
                """
                SELECT CASE WHEN %s THEN s.max_inside END AS max_inside,
                       %s AS opens_in_ms,
                       EXISTS (SELECT FROM session_seat_states
                               WHERE session_id = s.id AND held_by = :userId) AS is_holding
                FROM event_sessions s
                WHERE s.id = :sessionId
                """
                    .formatted(EventRepository.UPCOMING, EventRepository.OPENS_IN_MS))
            .param("sessionId", sessionId)
            .param("userId", userId)
            .query((rs, rowNum) ->
                new Door(
                    rs.getObject("max_inside", Integer.class),
                    rs.getObject("opens_in_ms", Long.class),
                    rs.getBoolean("is_holding")))
            .optional();
    return door.map(it ->
        it.maxInside() == null || it.isHolding()
            ? Turn.INSIDE
            : queueUp(sessionId, userId, it.maxInside(), it.opensInMs()));
  }

  private Turn queueUp(long sessionId, long userId, int maxInside, Long opensInMs) {
    record Entry(long place, boolean isAdmitted) {}
    Entry mine =
        jdbc.sql(
                """
                INSERT INTO queue_entries AS mine (session_id, user_id, place)
                SELECT s.id, :userId,
                       CASE WHEN :isEarly THEN -1 - floor(random() * 1e15)::bigint
                            ELSE nextval(pg_get_serial_sequence('queue_entries', 'place')) END
                FROM event_sessions s
                WHERE s.id = :sessionId
                ON CONFLICT (session_id, user_id) DO UPDATE
                SET seen_at = statement_timestamp(),
                    -- Lấy chỗ mới ở cuối hàng nếu đã vào và đã hết thời gian, hoặc bốc thăm rồi mà
                    -- lúc mở bán lại đi vắng. Không thì ghé qua một lần từ tuần trước là được ưu tiên.
                    place = CASE WHEN mine.admitted_until <= statement_timestamp()
                                   OR (NOT :isEarly AND mine.place < 0
                                       AND mine.seen_at < (
                                         SELECT sale_opens_at FROM event_sessions
                                         WHERE id = :sessionId) - :awayMs * interval '1 millisecond')
                                 THEN excluded.place ELSE mine.place END,
                    admitted_until = CASE WHEN mine.admitted_until > statement_timestamp()
                                          THEN mine.admitted_until END
                RETURNING place, admitted_until IS NOT NULL AS is_admitted
                """)
            .param("sessionId", sessionId)
            .param("userId", userId)
            .param("isEarly", opensInMs != null)
            .param("awayMs", away.toMillis())
            .query((rs, rowNum) -> new Entry(rs.getLong("place"), rs.getBoolean("is_admitted")))
            .single();
    if (opensInMs != null) return new Turn(false, 0, opensInMs);
    if (mine.isAdmitted()) return Turn.INSIDE;

    // Trong phòng có trống hết thì cũng chưa tới lượt. Hầu hết các lần hỏi dừng ở đây, nên hàng dài
    // cũng không phải chờ khoá.
    int ahead = countAhead(sessionId, mine.place());
    if (ahead >= maxInside) return Turn.waiting(ahead);

    // Từng người một qua cửa. Phải khoá trước rồi mới đếm bằng câu khác: đếm trong cùng câu thì vẫn
    // là số người lúc chưa khoá, và hai người cùng thấy còn đúng một chỗ.
    jdbc.sql("SELECT id FROM event_sessions WHERE id = :sessionId FOR NO KEY UPDATE")
        .param("sessionId", sessionId)
        .query(Long.class)
        .single();
    ahead = countAhead(sessionId, mine.place());
    if (ahead >= maxInside - countInside(sessionId)) return Turn.waiting(ahead);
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

  /** Các suất sắp diễn, suất gần nhất lên trước. */
  List<AdminQueue> findForAdmin() {
    return jdbc.sql(
            """
            SELECT s.id, e.title, v.name AS venue_name, s.starts_at, s.max_inside,
                   %s AS opens_at,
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
                .formatted(EventRepository.OPENS_AT, INSIDE, IS_WAITING, EventRepository.UPCOMING))
        .param("awayMs", away.toMillis())
        .query((rs, rowNum) ->
            new AdminQueue(
                rs.getLong("id"),
                rs.getString("title"),
                rs.getString("venue_name"),
                EventRepository.instant(rs, "starts_at"),
                EventRepository.nullableInstant(rs, "opens_at"),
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
                    + EventRepository.UPCOMING)
            .param("maxInside", maxInside)
            .param("sessionId", sessionId)
            .update()
        == 1;
  }
}
