package com.seatscape.order;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Chỉ mới đọc đơn. Tạo đơn và thanh toán là việc của T8. */
@Repository
class OrderRepository {

  private static final int ADMIN_LIMIT = 200;

  private static final String SELECT =
      """
      SELECT o.id, u.email, e.title, v.name AS venue_name, s.starts_at, o.status, o.total,
             o.created_at
      FROM orders o
      JOIN users u ON u.id = o.user_id
      JOIN event_sessions s ON s.id = o.session_id
      JOIN events e ON e.id = s.event_id
      JOIN venues v ON v.id = s.venue_id
      """;

  private static final String NEWEST_FIRST = " ORDER BY o.created_at DESC, o.id DESC";

  private final JdbcClient jdbc;

  OrderRepository(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  /**
   * @param total đồng Việt Nam
   */
  record Order(
      long id,
      String email,
      String title,
      String venueName,
      Instant startsAt,
      String status,
      long total,
      Instant createdAt) {}

  List<Order> findByUser(long userId) {
    return jdbc.sql(SELECT + "WHERE o.user_id = :userId" + NEWEST_FIRST)
        .param("userId", userId)
        .query(OrderRepository::read)
        .list();
  }

  /** Bắt buộc nói rõ của ai, để không có cách nào vô tình lấy đơn của người khác. */
  Optional<Order> findByIdAndUser(long id, long userId) {
    return jdbc.sql(SELECT + "WHERE o.id = :id AND o.user_id = :userId")
        .param("id", id)
        .param("userId", userId)
        .query(OrderRepository::read)
        .optional();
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
        rs.getLong("total"),
        rs.getObject("created_at", OffsetDateTime.class).toInstant());
  }
}
