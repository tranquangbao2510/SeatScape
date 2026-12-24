package com.seatscape.event;

import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Giữ ghế trong lúc chờ thanh toán. Mỗi người có tối đa một nhóm ghế đang giữ trong mỗi suất.
 *
 * <p>Mỗi lượt giữ một ghế kéo dài tối đa {@code duration}, kể cả khi bỏ giữa chừng rồi giữ lại.
 * Muốn có lượt mới thì ghế đó phải được để trống ít nhất {@code rest}, cho người khác còn kịp lấy.
 *
 * <p>Mọi giao dịch đụng tới ghế đang giữ phải khoá theo cùng một thứ tự: dòng của người dùng trước,
 * rồi các ghế theo {@code seat_id} tăng dần, sau cùng mới tới hàng chờ. Khoá khác thứ tự thì hai
 * giao dịch có thể chờ nhau mãi.
 *
 * <p>Mọi so sánh giờ đều dùng {@code statement_timestamp()} của database, trong câu chạy sau khi đã
 * khoá xong. {@code now()} đứng yên từ đầu giao dịch, mà giao dịch có thể phải chờ khoá khá lâu.
 */
@Repository
public class HoldRepository {

  /**
   * Lượt giữ gần nhất của {@code :userId} ở ghế {@code seat}: hết lúc nào, và từ lúc nào thì có
   * lượt mới. Cả hai là {@code NULL} nếu người đó chưa giữ, hoặc đã có người khác giữ sau họ.
   */
  private static final String TURN =
      """
      LATERAL (
        SELECT CASE WHEN seat.held_by = :userId THEN seat.hold_expires_at
                    WHEN seat.released_by = :userId THEN seat.released_turn_ends_at
                    END AS ends_at,
               CASE WHEN seat.held_by = :userId THEN seat.hold_expires_at
                    WHEN seat.released_by = :userId THEN seat.released_at
                    END + :restMs * interval '1 millisecond' AS rested_at) AS turn
      """;

  private final JdbcClient jdbc;
  private final QueueRepository queue;
  private final Duration duration;
  private final Duration rest;
  private final int maxSeats;

  HoldRepository(
      JdbcClient jdbc,
      QueueRepository queue,
      @Value("${seatscape.hold.duration}") Duration duration,
      @Value("${seatscape.hold.rest}") Duration rest,
      @Value("${seatscape.hold.max-seats}") int maxSeats) {
    this.jdbc = jdbc;
    this.queue = queue;
    this.duration = duration;
    this.rest = rest;
    this.maxSeats = maxSeats;
  }

  /**
   * Tình trạng ghế của một suất, theo mắt một người. Ghế không có trong {@code held}, {@code sold}
   * hay {@code myHold} là còn trống.
   *
   * @param onSale giữ ghế được ngay lúc này
   * @param opensInMs chưa tới giờ mở bán thì còn bao nhiêu mili giây. {@code null} nếu đang bán
   *     hoặc đã ngừng bán
   * @param layoutRevision sơ đồ phòng đang ở bản nào. Khác bản đã tải thì phải tải lại sơ đồ và giá
   * @param isCancelled suất đã bị huỷ, để trang nào đang mở cũng báo ngay được
   * @param sessionRevision suất đang ở bản nào, cũng để biết khi nào phải tải lại
   * @param maxSeats mỗi người giữ được mấy ghế
   * @param held ghế người khác đang giữ
   * @param myHold {@code null} nếu không giữ ghế nào
   * @param visitMsLeft suất có hàng chờ thì còn được chọn ghế bao nhiêu mili giây. {@code null} nếu
   *     không có hàng chờ, hoặc đã hết thời gian và chỉ còn ở lại để trả tiền cho ghế đang giữ
   */
  public record Availability(
      boolean onSale,
      Long opensInMs,
      boolean isCancelled,
      int layoutRevision,
      int sessionRevision,
      int maxSeats,
      List<Long> held,
      List<Long> sold,
      Hold myHold,
      Long visitMsLeft) {

    /** Đã diễn hoặc đã huỷ. Suất chưa tới giờ mở bán thì không tính. */
    public boolean hasEnded() {
      return !onSale && opensInMs == null;
    }
  }

  /**
   * @param total đồng Việt Nam
   * @param msLeft còn bao nhiêu mili giây. Không gửi giờ hết hạn, vì đồng hồ máy người xem có thể
   *     sai.
   */
  public record Hold(List<Long> seatIds, long total, long msLeft) {}

  /** Có ghế đã bán hoặc người khác đang giữ, nên không giữ được ghế nào trong nhóm. */
  public static class SeatsTakenException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    private final transient List<Long> seatIds;

    SeatsTakenException(List<Long> seatIds) {
      super("Ghế đã có người lấy: " + seatIds);
      this.seatIds = seatIds;
    }

    List<Long> seatIds() {
      return seatIds;
    }
  }

  /** Vừa giữ hết giờ các ghế này, phải để trống một lúc rồi mới được giữ tiếp. */
  public static class SeatsRestingException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    private final transient List<Long> seatIds;
    private final transient Duration wait;

    SeatsRestingException(List<Long> seatIds, Duration wait) {
      super("Bạn vừa giữ hết giờ các ghế này: " + seatIds);
      this.seatIds = seatIds;
      this.wait = wait;
    }

    List<Long> seatIds() {
      return seatIds;
    }

    /** Còn bao lâu nữa thì giữ lại được. */
    Duration waitTime() {
      return wait;
    }
  }

  public static class NotOnSaleException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public NotOnSaleException() {
      super("Suất này đã ngừng bán");
    }
  }

  /**
   * Rỗng nếu không có suất này.
   *
   * @param userId {@code null} nếu chưa đăng nhập
   * @throws MustQueueException nếu suất có hàng chờ và chưa tới lượt người này
   */
  @Transactional(readOnly = true)
  public Optional<Availability> findAvailability(long sessionId, Long userId) {
    return findSale(sessionId).map(sale -> readIfInside(sessionId, userId, sale));
  }

  private Availability readIfInside(long sessionId, Long userId, Sale sale) {
    if (sale.hasQueue() && userId == null) throw new MustQueueException();
    Availability seats = readAvailability(sessionId, userId, sale);
    if (sale.hasQueue() && seats.visitMsLeft() == null && seats.myHold() == null) {
      throw new MustQueueException();
    }
    return seats;
  }

  /**
   * Các ghế đang trống mà riêng người này chưa giữ được, vì vừa giữ hết giờ. Giữ thì bị {@link
   * SeatsRestingException}.
   */
  public List<Long> findResting(long sessionId, long userId) {
    return jdbc.sql(
            """
            SELECT seat_id
            FROM session_seats seat
            CROSS JOIN %s
            WHERE session_id = :sessionId
              AND turn.ends_at <= statement_timestamp()
              AND turn.rested_at > statement_timestamp()
            """
                .formatted(TURN))
        .param("userId", userId)
        .param("restMs", rest.toMillis())
        .param("sessionId", sessionId)
        .query(Long.class)
        .list();
  }

  /**
   * Giữ đúng các ghế này, được hết hoặc không được ghế nào. Đang giữ nhóm khác trong cùng suất thì
   * nhóm này thay nhóm đó và dùng tiếp thời gian còn lại, nên đổi ghế không kéo dài được giờ giữ.
   * Bỏ giữ rồi giữ lại cũng vậy. Ghế đang giữ từ trước thì giữ nguyên giá đã chốt. Gọi lại với cùng
   * các ghế thì không có gì thay đổi.
   *
   * @return rỗng nếu không có suất này
   * @throws NotOpenYetException nếu chưa tới giờ mở bán
   * @throws MustQueueException nếu suất có hàng chờ và chưa tới lượt người này, hoặc đã hết thời
   *     gian chọn ghế mà không giữ ghế nào
   * @throws SeatsTakenException nếu có ghế không còn trống. Các ghế đang giữ từ trước vẫn còn.
   * @throws SeatsRestingException nếu vừa giữ hết giờ một trong các ghế này. Các ghế đang giữ từ
   *     trước vẫn còn.
   * @throws IllegalArgumentException nếu quá nhiều ghế, hoặc có ghế không thuộc suất này
   */
  @Transactional
  public Optional<Availability> hold(long sessionId, long userId, Set<Long> seatIds) {
    if (seatIds.isEmpty() || seatIds.size() > maxSeats) {
      throw new IllegalArgumentException("Phải chọn từ 1 đến %d ghế".formatted(maxSeats));
    }
    lock(sessionId, userId, seatIds);
    Optional<Sale> sale = findSale(sessionId);
    if (sale.isEmpty()) return Optional.empty();
    if (sale.get().opensInMs() != null) throw new NotOpenYetException(sale.get().opensInMs());
    if (!sale.get().isOn()) throw new NotOnSaleException();

    List<LockedSeat> locked = readLocked(sessionId, userId, seatIds);
    if (sale.get().hasQueue()
        && locked.stream().noneMatch(LockedSeat::isMine)
        && queue.findMsLeft(sessionId, userId).isEmpty()) {
      throw new MustQueueException();
    }
    List<LockedSeat> wanted = locked.stream().filter(seat -> seatIds.contains(seat.id())).toList();
    if (wanted.size() < seatIds.size()) {
      throw new IllegalArgumentException("Có ghế không thuộc suất này");
    }
    List<Long> taken = wanted.stream().filter(LockedSeat::isTaken).map(LockedSeat::id).toList();
    if (!taken.isEmpty()) throw new SeatsTakenException(taken);

    List<LockedSeat> resting = wanted.stream().filter(seat -> seat.restMsLeft() > 0).toList();
    if (!resting.isEmpty()) {
      long wait = resting.stream().mapToLong(LockedSeat::restMsLeft).max().getAsLong();
      throw new SeatsRestingException(
          resting.stream().map(LockedSeat::id).toList(), Duration.ofMillis(wait));
    }

    // Nhóm đang giữ và các ghế vừa bỏ giữ có thể thuộc nhiều lượt, lấy lượt hết sớm nhất.
    OffsetDateTime currentTurnEndsAt =
        locked.stream()
            .filter(seat -> seat.isMine() || seatIds.contains(seat.id()))
            .map(LockedSeat::turnEndsAt)
            .filter(Objects::nonNull)
            .min(OffsetDateTime::compareTo)
            .orElse(null);
    release(sessionId, userId);
    jdbc.sql(
            """
            UPDATE session_seats
            SET status = 'HELD',
                price = CASE WHEN seat_id = ANY(:alreadyMine) THEN price ELSE list_price END,
                held_by = :userId,
                hold_expires_at =
                  coalesce(
                    :currentTurnEndsAt::timestamptz,
                    statement_timestamp() + :ms * interval '1 millisecond'),
                released_by = NULL,
                released_at = NULL,
                released_turn_ends_at = NULL
            WHERE session_id = :sessionId AND seat_id = ANY(:seatIds)
            """)
        .param("userId", userId)
        .param("currentTurnEndsAt", currentTurnEndsAt)
        .param(
            "alreadyMine",
            wanted.stream().filter(LockedSeat::isMine).map(LockedSeat::id).toArray(Long[]::new))
        .param("ms", duration.toMillis())
        .param("sessionId", sessionId)
        .param("seatIds", seatIds.toArray(Long[]::new))
        .update();
    return Optional.of(readAvailability(sessionId, userId, sale.get()));
  }

  /**
   * Trả lại mọi ghế mình đang giữ trong suất này.
   *
   * @return rỗng nếu không có suất này
   * @throws MustQueueException nếu suất có hàng chờ và chưa tới lượt người này. Người đang giữ ghế
   *     thì luôn trả lại được.
   */
  @Transactional
  public Optional<Availability> releaseAll(long sessionId, long userId) {
    lock(sessionId, userId, Set.of());
    Optional<Sale> sale = findSale(sessionId);
    // Câu trả lời có tình trạng ghế, nên xem được thì mới cho bỏ giữ.
    sale.ifPresent(it -> readIfInside(sessionId, userId, it));
    release(sessionId, userId);
    return sale.map(it -> readAvailability(sessionId, userId, it));
  }

  /**
   * Khoá người dùng và các ghế họ đang giữ trong suất này cho tới hết giao dịch, để trong lúc trả
   * tiền thì các ghế đó không đổi được.
   *
   * @return tình trạng ghế sau khi đã khoá, rỗng nếu không có suất này
   */
  @Transactional(propagation = Propagation.MANDATORY)
  public Optional<Availability> lockHold(long sessionId, long userId) {
    lock(sessionId, userId, Set.of());
    return findSale(sessionId).map(sale -> readAvailability(sessionId, userId, sale));
  }

  /**
   * Bán cho người này các ghế họ đang giữ, và nhường chỗ của họ cho người sau trong hàng chờ. Phải
   * gọi {@link #lockHold} trước để biết chắc là còn.
   */
  @Transactional(propagation = Propagation.MANDATORY)
  public void sell(long sessionId, long userId, List<Long> seatIds, long orderId) {
    int sold =
        jdbc.sql(
                """
                UPDATE session_seats
                SET status = 'SOLD', held_by = NULL, hold_expires_at = NULL, order_id = :orderId
                WHERE session_id = :sessionId AND held_by = :userId AND seat_id = ANY(:seatIds)
                """)
            .param("orderId", orderId)
            .param("sessionId", sessionId)
            .param("userId", userId)
            .param("seatIds", seatIds.toArray(Long[]::new))
            .update();
    if (sold != seatIds.size()) {
      throw new IllegalStateException(
          "Chỉ bán được %d trong %d ghế".formatted(sold, seatIds.size()));
    }
    queue.leave(sessionId, userId);
  }

  /**
   * Khoá người dùng và các ghế đã bán trong đơn này cho tới hết giao dịch, theo đúng thứ tự như lúc
   * mua.
   */
  @Transactional(propagation = Propagation.MANDATORY)
  public void lockSold(long orderId, long userId) {
    lockUser(userId);
    jdbc.sql(
            "SELECT seat_id FROM session_seats WHERE order_id = :orderId ORDER BY seat_id FOR UPDATE")
        .param("orderId", orderId)
        .query(Long.class)
        .list();
  }

  /**
   * Các ghế này của đơn thành ghế trống, ai cũng mua được ngay. Phải gọi {@link #lockSold} trước.
   */
  @Transactional(propagation = Propagation.MANDATORY)
  public void takeBack(long orderId, List<Long> seatIds) {
    int freed =
        jdbc.sql(
                """
                UPDATE session_seats SET status = 'AVAILABLE', order_id = NULL
                WHERE order_id = :orderId AND seat_id = ANY(:seatIds)
                """)
            .param("orderId", orderId)
            .param("seatIds", seatIds.toArray(Long[]::new))
            .update();
    if (freed != seatIds.size()) {
      throw new IllegalStateException(
          "Chỉ lấy lại được %d trong %d ghế".formatted(freed, seatIds.size()));
    }
  }

  /**
   * @param isTaken đã bán, hoặc người khác đang giữ và chưa hết hạn
   * @param isMine mình đang giữ và chưa hết hạn
   * @param turnEndsAt lượt giữ gần nhất của mình kéo dài tới lúc nào. {@code null} nếu chưa giữ bao
   *     giờ, hoặc ghế đã được để trống đủ lâu để có lượt mới.
   * @param restMsLeft lượt đó đã hết, còn phải để trống bao nhiêu mili giây. 0 là giữ được ngay.
   */
  private record LockedSeat(
      long id, boolean isTaken, boolean isMine, OffsetDateTime turnEndsAt, long restMsLeft) {}

  /**
   * Khoá các ghế muốn lấy và các ghế mình đang giữ, trong cùng một câu để thứ tự khoá luôn tăng
   * dần. Khoá người dùng trước để hai tab của cùng một người không cùng lúc giữ hai nhóm.
   */
  private void lock(long sessionId, long userId, Set<Long> seatIds) {
    lockUser(userId);
    jdbc.sql(
            """
            SELECT seat_id FROM session_seats
            WHERE session_id = :sessionId AND (seat_id = ANY(:seatIds) OR held_by = :userId)
            ORDER BY seat_id
            FOR UPDATE
            """)
        .param("userId", userId)
        .param("sessionId", sessionId)
        .param("seatIds", seatIds.toArray(Long[]::new))
        .query(Long.class)
        .list();
  }

  private void lockUser(long userId) {
    jdbc.sql("SELECT id FROM users WHERE id = :userId FOR NO KEY UPDATE")
        .param("userId", userId)
        .query(Long.class)
        .single();
  }

  private List<LockedSeat> readLocked(long sessionId, long userId, Set<Long> seatIds) {
    return jdbc.sql(
            """
            SELECT seat_id,
                   state.status = 'SOLD'
                     OR (state.status = 'HELD' AND state.held_by <> :userId) AS is_taken,
                   state.held_by IS NOT DISTINCT FROM :userId AS is_mine,
                   CASE WHEN turn.rested_at > statement_timestamp() THEN turn.ends_at END
                     AS turn_ends_at,
                   CASE WHEN turn.ends_at <= statement_timestamp()
                        THEN extract(epoch FROM turn.rested_at - statement_timestamp()) * 1000
                        END AS rest_ms_left
            FROM session_seat_states state
            JOIN session_seats seat USING (session_id, seat_id)
            CROSS JOIN %s
            WHERE session_id = :sessionId AND (seat_id = ANY(:seatIds) OR seat.held_by = :userId)
            """
                .formatted(TURN))
        .param("userId", userId)
        .param("restMs", rest.toMillis())
        .param("sessionId", sessionId)
        .param("seatIds", seatIds.toArray(Long[]::new))
        .query((rs, rowNum) ->
            new LockedSeat(
                rs.getLong("seat_id"),
                rs.getBoolean("is_taken"),
                rs.getBoolean("is_mine"),
                rs.getObject("turn_ends_at", OffsetDateTime.class),
                Math.max(0, rs.getLong("rest_ms_left"))))
        .list();
  }

  private void release(long sessionId, long userId) {
    jdbc.sql(
            """
            UPDATE session_seats
            SET status = 'AVAILABLE',
                held_by = NULL,
                hold_expires_at = NULL,
                released_by = held_by,
                released_at = least(statement_timestamp(), hold_expires_at),
                released_turn_ends_at = hold_expires_at
            WHERE session_id = :sessionId AND held_by = :userId
            """)
        .param("sessionId", sessionId)
        .param("userId", userId)
        .update();
  }

  private record Sale(
      boolean isOn,
      Long opensInMs,
      boolean isCancelled,
      int layoutRevision,
      int sessionRevision,
      boolean hasQueue) {}

  private Optional<Sale> findSale(long sessionId) {
    return jdbc.sql(
            """
            SELECT %s AS is_on, %s AS opens_in_ms, v.layout_revision, s.revision,
                   s.status = 'CANCELLED' AS is_cancelled,
                   -- Ngừng bán thì hết phải xếp hàng, để ai cũng vào xem được là đã ngừng bán. Chưa
                   -- mở bán thì vẫn phải, để ai cũng có mặt trong hàng lúc bốc thăm.
                   %s AND s.max_inside IS NOT NULL AS has_queue
            FROM event_sessions s JOIN venues v ON v.id = s.venue_id
            WHERE s.id = :id
            """
                .formatted(
                    EventRepository.ON_SALE, EventRepository.OPENS_IN_MS, EventRepository.UPCOMING))
        .param("id", sessionId)
        .query((rs, rowNum) ->
            new Sale(
                rs.getBoolean("is_on"),
                rs.getObject("opens_in_ms", Long.class),
                rs.getBoolean("is_cancelled"),
                rs.getInt("layout_revision"),
                rs.getInt("revision"),
                rs.getBoolean("has_queue")))
        .optional();
  }

  private Availability readAvailability(long sessionId, Long userId, Sale sale) {
    record Seat(long id, long price, boolean isSold, boolean isMine, long msLeft) {}
    List<Seat> seats =
        jdbc.sql(
                """
                SELECT seat_id, price, status = 'SOLD' AS is_sold,
                       held_by IS NOT DISTINCT FROM :userId::bigint AND status = 'HELD' AS is_mine,
                       extract(epoch FROM hold_expires_at - statement_timestamp()) * 1000 AS ms_left
                FROM session_seat_states
                WHERE session_id = :sessionId AND status <> 'AVAILABLE'
                ORDER BY seat_id
                """)
            .param("userId", userId)
            .param("sessionId", sessionId)
            .query((rs, rowNum) ->
                new Seat(
                    rs.getLong("seat_id"),
                    rs.getLong("price"),
                    rs.getBoolean("is_sold"),
                    rs.getBoolean("is_mine"),
                    rs.getLong("ms_left")))
            .list();
    List<Seat> mine = seats.stream().filter(Seat::isMine).toList();
    return new Availability(
        sale.isOn(),
        sale.opensInMs(),
        sale.isCancelled(),
        sale.layoutRevision(),
        sale.sessionRevision(),
        maxSeats,
        seats.stream().filter(seat -> !seat.isSold() && !seat.isMine()).map(Seat::id).toList(),
        seats.stream().filter(Seat::isSold).map(Seat::id).toList(),
        mine.isEmpty()
            ? null
            : new Hold(
                mine.stream().map(Seat::id).toList(),
                mine.stream().mapToLong(Seat::price).sum(),
                mine.getFirst().msLeft()),
        sale.hasQueue() && userId != null
            ? queue.findMsLeft(sessionId, userId).orElse(null)
            : null);
  }
}
