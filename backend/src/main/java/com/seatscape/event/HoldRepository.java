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
 * <p>Mọi giao dịch đụng tới ghế đang giữ phải khoá theo cùng một thứ tự: dòng của người dùng trước,
 * rồi các ghế theo {@code seat_id} tăng dần. Khoá khác thứ tự thì hai giao dịch có thể chờ nhau
 * mãi.
 *
 * <p>Mọi so sánh giờ đều dùng {@code statement_timestamp()} của database, trong câu chạy sau khi đã
 * khoá xong. {@code now()} đứng yên từ đầu giao dịch, mà giao dịch có thể phải chờ khoá khá lâu.
 */
@Repository
public class HoldRepository {

  private final JdbcClient jdbc;
  private final Duration duration;
  private final int maxSeats;

  HoldRepository(
      JdbcClient jdbc,
      @Value("${seatscape.hold.duration}") Duration duration,
      @Value("${seatscape.hold.max-seats}") int maxSeats) {
    this.jdbc = jdbc;
    this.duration = duration;
    this.maxSeats = maxSeats;
  }

  /**
   * Tình trạng ghế của một suất, theo mắt một người. Ghế không có trong {@code held}, {@code sold}
   * hay {@code myHold} là còn trống.
   *
   * @param layoutRevision sơ đồ phòng đang ở bản nào. Khác bản đã tải thì phải tải lại sơ đồ và giá
   * @param maxSeats mỗi người giữ được mấy ghế
   * @param held ghế người khác đang giữ
   * @param myHold {@code null} nếu không giữ ghế nào
   */
  public record Availability(
      boolean onSale,
      int layoutRevision,
      int maxSeats,
      List<Long> held,
      List<Long> sold,
      Hold myHold) {}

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
   */
  @Transactional(readOnly = true)
  public Optional<Availability> findAvailability(long sessionId, Long userId) {
    return findSale(sessionId).map(sale -> readAvailability(sessionId, userId, sale));
  }

  /**
   * Giữ đúng các ghế này, được hết hoặc không được ghế nào. Đang giữ nhóm khác trong cùng suất thì
   * nhóm này thay nhóm đó và dùng tiếp thời gian còn lại, nên đổi ghế không kéo dài được giờ giữ.
   * Gọi lại với cùng các ghế thì không có gì thay đổi.
   *
   * @return rỗng nếu không có suất này
   * @throws SeatsTakenException nếu có ghế không còn trống. Các ghế đang giữ từ trước vẫn còn.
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
    if (!sale.get().isOn()) throw new NotOnSaleException();

    List<LockedSeat> locked = readLocked(sessionId, userId, seatIds);
    List<LockedSeat> wanted = locked.stream().filter(seat -> seatIds.contains(seat.id())).toList();
    if (wanted.size() < seatIds.size()) {
      throw new IllegalArgumentException("Có ghế không thuộc suất này");
    }
    List<Long> taken = wanted.stream().filter(LockedSeat::isTaken).map(LockedSeat::id).toList();
    if (!taken.isEmpty()) throw new SeatsTakenException(taken);

    OffsetDateTime currentExpiry =
        locked.stream().map(LockedSeat::myExpiry).filter(Objects::nonNull).findFirst().orElse(null);
    release(sessionId, userId);
    jdbc.sql(
            """
            UPDATE session_seats
            SET status = 'HELD',
                held_by = :userId,
                hold_expires_at =
                  coalesce(
                    :currentExpiry::timestamptz,
                    statement_timestamp() + :ms * interval '1 millisecond')
            WHERE session_id = :sessionId AND seat_id = ANY(:seatIds)
            """)
        .param("userId", userId)
        .param("currentExpiry", currentExpiry)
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
   */
  @Transactional
  public Optional<Availability> releaseAll(long sessionId, long userId) {
    lock(sessionId, userId, Set.of());
    release(sessionId, userId);
    return findSale(sessionId).map(sale -> readAvailability(sessionId, userId, sale));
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
    return findAvailability(sessionId, userId);
  }

  /**
   * Bán cho người này các ghế họ đang giữ. Phải gọi {@link #lockHold} trước để biết chắc là còn.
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
  }

  /**
   * @param isTaken đã bán, hoặc người khác đang giữ và chưa hết hạn
   * @param myExpiry {@code null} nếu mình không giữ ghế này, hoặc đã hết hạn
   */
  private record LockedSeat(long id, boolean isTaken, OffsetDateTime myExpiry) {}

  /**
   * Khoá các ghế muốn lấy và các ghế mình đang giữ, trong cùng một câu để thứ tự khoá luôn tăng
   * dần. Khoá người dùng trước để hai tab của cùng một người không cùng lúc giữ hai nhóm.
   */
  private void lock(long sessionId, long userId, Set<Long> seatIds) {
    jdbc.sql("SELECT id FROM users WHERE id = :userId FOR NO KEY UPDATE")
        .param("userId", userId)
        .query(Long.class)
        .single();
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

  private List<LockedSeat> readLocked(long sessionId, long userId, Set<Long> seatIds) {
    return jdbc.sql(
            """
            SELECT seat_id,
                   status = 'SOLD' OR (status = 'HELD' AND held_by <> :userId) AS is_taken,
                   CASE WHEN held_by = :userId THEN hold_expires_at END AS my_expiry
            FROM session_seat_states
            WHERE session_id = :sessionId AND (seat_id = ANY(:seatIds) OR held_by = :userId)
            """)
        .param("userId", userId)
        .param("sessionId", sessionId)
        .param("seatIds", seatIds.toArray(Long[]::new))
        .query((rs, rowNum) ->
            new LockedSeat(
                rs.getLong("seat_id"),
                rs.getBoolean("is_taken"),
                rs.getObject("my_expiry", OffsetDateTime.class)))
        .list();
  }

  private void release(long sessionId, long userId) {
    jdbc.sql(
            """
            UPDATE session_seats
            SET status = 'AVAILABLE', held_by = NULL, hold_expires_at = NULL
            WHERE session_id = :sessionId AND held_by = :userId
            """)
        .param("sessionId", sessionId)
        .param("userId", userId)
        .update();
  }

  private record Sale(boolean isOn, int layoutRevision) {}

  private Optional<Sale> findSale(long sessionId) {
    return jdbc.sql(
            """
            SELECT %s AS is_on, v.layout_revision
            FROM event_sessions s JOIN venues v ON v.id = s.venue_id
            WHERE s.id = :id
            """
                .formatted(EventRepository.ON_SALE))
        .param("id", sessionId)
        .query((rs, rowNum) -> new Sale(rs.getBoolean("is_on"), rs.getInt("layout_revision")))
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
        sale.layoutRevision(),
        maxSeats,
        seats.stream().filter(seat -> !seat.isSold() && !seat.isMine()).map(Seat::id).toList(),
        seats.stream().filter(Seat::isSold).map(Seat::id).toList(),
        mine.isEmpty()
            ? null
            : new Hold(
                mine.stream().map(Seat::id).toList(),
                mine.stream().mapToLong(Seat::price).sum(),
                mine.getFirst().msLeft()));
  }
}
