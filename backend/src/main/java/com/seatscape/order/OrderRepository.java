package com.seatscape.order;

import com.seatscape.order.OrderService.Purchase;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Đơn và vé. Việc khoá và bán ghế nằm ở {@code HoldRepository}. */
@Repository
class OrderRepository {

  private static final int ADMIN_LIMIT = 200;

  private static final String SELECT =
      """
      SELECT o.id, u.email, e.title, v.name AS venue_name, s.starts_at, o.status,
             o.original_total, o.discount, code.code AS discount_code, o.total,
             (SELECT coalesce(sum(price - discount), 0) FROM tickets
              WHERE order_id = o.id AND status = 'CANCELLED') AS refunded,
             -- Tự huỷ hết vé từ trước thì đơn này không liên quan gì tới lúc cả suất bị huỷ.
             CASE WHEN EXISTS (SELECT FROM tickets
                               WHERE order_id = o.id AND cancelled_at >= s.cancelled_at)
                  THEN s.cancel_reason END AS cancel_reason,
             o.created_at,
             bought.sections, bought.row_labels, bought.seat_numbers
      FROM orders o
      JOIN users u ON u.id = o.user_id
      JOIN event_sessions s ON s.id = o.session_id
      JOIN events e ON e.id = s.event_id
      JOIN venues v ON v.id = s.venue_id
      LEFT JOIN discount_codes code ON code.id = o.discount_code_id
      CROSS JOIN LATERAL (
        SELECT array_agg(section ORDER BY id) AS sections,
               array_agg(row_label ORDER BY id) AS row_labels,
               array_agg(seat_number ORDER BY id) AS seat_numbers
        FROM seats
        WHERE id = ANY(o.seat_ids)
          -- Huỷ bớt vài vé thì chỉ còn các ghế chưa huỷ.
          AND (o.status <> 'PAID'
               OR id IN (SELECT seat_id FROM tickets
                         WHERE order_id = o.id AND status = 'VALID'))) AS bought
      """;

  private static final String NEWEST_FIRST = " ORDER BY o.created_at DESC, o.id DESC";

  private final JdbcClient jdbc;
  private final Duration cancelBefore;

  OrderRepository(
      JdbcClient jdbc, @Value("${seatscape.cancellation.before-start}") Duration cancelBefore) {
    this.jdbc = jdbc;
    this.cancelBefore = cancelBefore;
  }

  record OrderedSeat(String section, String row, int number) {}

  /**
   * @param originalTotal tiền vé khi chưa giảm, đồng Việt Nam
   * @param discountCode {@code null} nếu không dùng mã giảm giá
   * @param total số tiền đã thu lúc mua, bằng {@code originalTotal} trừ {@code discount}
   * @param refunded số tiền đã hoàn cho các vé bị huỷ, nằm trong {@code total}
   * @param cancelReason vì sao đơn này mất vé khi cả suất bị huỷ, {@code null} nếu không phải vậy
   * @param seats các ghế định mua, kể cả khi không trả được tiền. Đơn huỷ bớt vài vé thì chỉ gồm
   *     các ghế còn vé
   */
  record Order(
      long id,
      String email,
      String title,
      String venueName,
      Instant startsAt,
      String status,
      long originalTotal,
      long discount,
      String discountCode,
      long total,
      long refunded,
      String cancelReason,
      Instant createdAt,
      List<OrderedSeat> seats) {}

  /**
   * @param price giá khi chưa giảm, đồng Việt Nam
   * @param discount phần được giảm của vé này
   * @param qrToken nội dung mã QR. Ai có mã này là có vé, nên chỉ gửi cho chủ đơn.
   * @param usedAt lúc được quét cho vào, {@code null} nếu chưa dùng
   */
  record Ticket(
      long id, OrderedSeat seat, long price, long discount, UUID qrToken, Instant usedAt) {}

  /**
   * Vé không còn vào cửa được, nên không kèm mã QR.
   *
   * @param refund số tiền đã hoàn, đồng Việt Nam
   */
  record CancelledTicket(long id, OrderedSeat seat, long refund, Instant cancelledAt) {}

  /**
   * @param tickets các vé còn hiệu lực, rỗng nếu đơn chưa trả tiền được hoặc đã huỷ hết
   * @param cancelBy tự huỷ vé được tới lúc nào
   * @param canCancel bây giờ có còn tự huỷ được không, theo đồng hồ của database
   */
  record OrderWithTickets(
      Order order,
      List<Ticket> tickets,
      List<CancelledTicket> cancelledTickets,
      Instant cancelBy,
      boolean canCancel) {}

  /** Một đơn đã có, đủ để biết yêu cầu gửi lại có đúng là của đơn đó không. */
  record PlacedOrder(long id, long sessionId, List<Long> seatIds) {

    boolean isFor(long session, List<Long> seats) {
      return sessionId == session && seatIds.equals(seats);
    }
  }

  /**
   * @param amount số tiền được giảm, đồng Việt Nam
   */
  record AppliedDiscount(long codeId, long amount) {}

  /**
   * @param discount {@code null} nếu không dùng mã giảm giá
   */
  long create(long userId, Purchase purchase, AppliedDiscount discount, String status) {
    return jdbc.sql(
            """
            INSERT INTO orders (user_id, session_id, seat_ids, status, total, discount,
                                discount_code_id, idempotency_key)
            VALUES (:userId, :sessionId, :seatIds, :status, :total, :discount, :codeId, :key)
            RETURNING id
            """)
        .param("userId", userId)
        .param("sessionId", purchase.sessionId())
        .param("seatIds", purchase.seatIds().toArray(Long[]::new))
        .param("status", status)
        .param("total", purchase.total())
        .param("discount", discount == null ? 0 : discount.amount())
        .param("codeId", discount == null ? null : discount.codeId())
        .param("key", purchase.idempotencyKey())
        .query(Long.class)
        .single();
  }

  /**
   * Ghi lại một lần không trả được tiền. Mỗi người chỉ có một đơn hỏng trong mỗi suất: hỏng lần nữa
   * thì ghi đè lên đơn hỏng trước, không thì bấm bao nhiêu lần có bấy nhiêu đơn. Phải khoá người
   * dùng trước, để hai yêu cầu cùng lúc không tạo ra hai đơn.
   */
  long recordFailure(long userId, Purchase purchase, AppliedDiscount discount, String status) {
    return jdbc.sql(
            """
            UPDATE orders
            SET seat_ids = :seatIds, status = :status, total = :total, discount = :discount,
                discount_code_id = :codeId, idempotency_key = :key, created_at = now()
            WHERE id = (SELECT max(id) FROM orders
                        WHERE user_id = :userId AND session_id = :sessionId
                          AND status IN ('FAILED', 'EXPIRED'))
            RETURNING id
            """)
        .param("userId", userId)
        .param("sessionId", purchase.sessionId())
        .param("seatIds", purchase.seatIds().toArray(Long[]::new))
        .param("status", status)
        .param("total", purchase.total())
        .param("discount", discount == null ? 0 : discount.amount())
        .param("codeId", discount == null ? null : discount.codeId())
        .param("key", purchase.idempotencyKey())
        .query(Long.class)
        .optional()
        .orElseGet(() -> create(userId, purchase, discount, status));
  }

  /**
   * Mỗi ghế đã bán trong đơn này một vé, mã QR do database sinh ngẫu nhiên.
   *
   * <p>Tiền giảm chia theo giá vé. Mỗi vé lấy phần giảm cộng dồn tới nó trừ phần cộng dồn tới vé
   * trước, nên làm tròn kiểu gì thì cộng lại vẫn đúng bằng tiền giảm của cả đơn.
   */
  void issueTickets(long orderId) {
    jdbc.sql(
            """
            INSERT INTO tickets (order_id, session_id, seat_id, price, discount)
            SELECT order_id, session_id, seat_id, price,
                   div(discount * price_so_far, greatest(original_total, 1))
                     - div(discount * (price_so_far - price), greatest(original_total, 1))
            FROM (SELECT ss.order_id, ss.session_id, ss.seat_id, ss.price, o.discount,
                         o.original_total, sum(ss.price) OVER (ORDER BY ss.seat_id) AS price_so_far
                  FROM session_seats ss JOIN orders o ON o.id = ss.order_id
                  WHERE o.id = :orderId) AS sold
            """)
        .param("orderId", orderId)
        .update();
  }

  Optional<PlacedOrder> findByKey(long userId, String idempotencyKey) {
    return jdbc.sql(
            """
            SELECT id, session_id, seat_ids FROM orders
            WHERE user_id = :userId AND idempotency_key = :key
            """)
        .param("userId", userId)
        .param("key", idempotencyKey)
        .query((rs, rowNum) ->
            new PlacedOrder(
                rs.getLong("id"),
                rs.getLong("session_id"),
                List.of((Long[]) rs.getArray("seat_ids").getArray())))
        .optional();
  }

  List<Order> findByUser(long userId) {
    return jdbc.sql(SELECT + "WHERE o.user_id = :userId" + NEWEST_FIRST)
        .param("userId", userId)
        .query(OrderRepository::read)
        .list();
  }

  /** Bắt buộc nói rõ của ai, để không có cách nào vô tình lấy đơn hay vé của người khác. */
  Optional<OrderWithTickets> findByIdAndUser(long id, long userId) {
    return jdbc.sql(SELECT + "WHERE o.id = :id AND o.user_id = :userId")
        .param("id", id)
        .param("userId", userId)
        .query(OrderRepository::read)
        .optional()
        .map(order -> {
          CancelWindow window = findCancelWindow(id);
          return new OrderWithTickets(
              order, findTickets(id), findCancelledTickets(id), window.closesAt(), window.isOpen());
        });
  }

  /**
   * Thời gian người mua được tự huỷ vé.
   *
   * @param isOpen tính ngay lúc hỏi, nên phải hỏi sau khi đã khoá xong
   */
  record CancelWindow(Instant closesAt, boolean isOpen) {}

  CancelWindow findCancelWindow(long orderId) {
    return jdbc.sql(
            """
            SELECT closes_at, status = 'ON_SALE' AND closes_at > statement_timestamp() AS is_open
            FROM (SELECT s.status, s.starts_at - :beforeMs * interval '1 millisecond' AS closes_at
                  FROM orders o JOIN event_sessions s ON s.id = o.session_id
                  WHERE o.id = :orderId) AS session
            """)
        .param("beforeMs", cancelBefore.toMillis())
        .param("orderId", orderId)
        .query((rs, rowNum) ->
            new CancelWindow(
                rs.getObject("closes_at", OffsetDateTime.class).toInstant(),
                rs.getBoolean("is_open")))
        .single();
  }

  private List<CancelledTicket> findCancelledTickets(long orderId) {
    return jdbc.sql(
            """
            SELECT t.id, t.price - t.discount AS refund, t.cancelled_at,
                   seats.section, seats.row_label, seats.seat_number
            FROM tickets t
            JOIN seats ON seats.id = t.seat_id
            WHERE t.order_id = :orderId AND t.status = 'CANCELLED'
            ORDER BY t.seat_id
            """)
        .param("orderId", orderId)
        .query((rs, rowNum) ->
            new CancelledTicket(
                rs.getLong("id"),
                new OrderedSeat(
                    rs.getString("section"), rs.getString("row_label"), rs.getInt("seat_number")),
                rs.getLong("refund"),
                rs.getObject("cancelled_at", OffsetDateTime.class).toInstant()))
        .list();
  }

  private List<Ticket> findTickets(long orderId) {
    return jdbc.sql(
            """
            SELECT t.id, t.qr_token, t.used_at, t.price, t.discount,
                   seats.section, seats.row_label, seats.seat_number
            FROM tickets t
            JOIN seats ON seats.id = t.seat_id
            WHERE t.order_id = :orderId AND t.status = 'VALID'
            ORDER BY t.seat_id
            """)
        .param("orderId", orderId)
        .query((rs, rowNum) -> {
          var usedAt = rs.getObject("used_at", OffsetDateTime.class);
          return new Ticket(
              rs.getLong("id"),
              new OrderedSeat(
                  rs.getString("section"), rs.getString("row_label"), rs.getInt("seat_number")),
              rs.getLong("price"),
              rs.getLong("discount"),
              rs.getObject("qr_token", UUID.class),
              usedAt == null ? null : usedAt.toInstant());
        })
        .list();
  }

  List<Order> findNewestForAdmin() {
    return jdbc.sql(SELECT + NEWEST_FIRST + " LIMIT " + ADMIN_LIMIT)
        .query(OrderRepository::read)
        .list();
  }

  private static Order read(ResultSet rs, int rowNum) throws SQLException {
    return new Order(
        rs.getLong("id"),
        rs.getString("email"),
        rs.getString("title"),
        rs.getString("venue_name"),
        rs.getObject("starts_at", OffsetDateTime.class).toInstant(),
        rs.getString("status"),
        rs.getLong("original_total"),
        rs.getLong("discount"),
        rs.getString("discount_code"),
        rs.getLong("total"),
        rs.getLong("refunded"),
        rs.getString("cancel_reason"),
        rs.getObject("created_at", OffsetDateTime.class).toInstant(),
        readSeats(rs));
  }

  private static List<OrderedSeat> readSeats(ResultSet rs) throws SQLException {
    // Ghế đã bị bỏ khỏi phòng sau một đơn hỏng thì không còn tên để hiện.
    if (rs.getArray("sections") == null) return List.of();
    var sections = (String[]) rs.getArray("sections").getArray();
    var rows = (String[]) rs.getArray("row_labels").getArray();
    var numbers = (Integer[]) rs.getArray("seat_numbers").getArray();
    return IntStream.range(0, sections.length)
        .mapToObj(i -> new OrderedSeat(sections[i], rows[i], numbers[i]))
        .toList();
  }
}
