package com.seatscape.order;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.seatscape.order.OrderRepository.OrderedSeat;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Vé nhìn từ phía người soát vé. */
@Repository
class CheckInRepository {

  private final JdbcClient jdbc;

  CheckInRepository(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  /**
   * @param usedAt {@code null} nếu chưa dùng
   * @param returnedAt lần gần nhất vé này được trả về chưa dùng vì quét nhầm, {@code null} nếu chưa
   *     bao giờ
   * @param isCancelled vé hoặc cả suất đã bị huỷ
   */
  record ScannedTicket(
      long id,
      long sessionId,
      String title,
      String venueName,
      Instant startsAt,
      OrderedSeat seat,
      Instant usedAt,
      Instant returnedAt,
      @JsonIgnore boolean isCancelled) {}

  /**
   * @param tickets số vé còn hiệu lực của suất
   * @param admitted số vé trong đó đã vào
   */
  record Attendance(int tickets, int admitted) {}

  /**
   * Kiểm tra và ghi trong cùng một câu lệnh. Hai cửa quét cùng một vé thì PostgreSQL bắt câu sau
   * chờ câu trước, rồi kiểm tra lại và thấy vé đã dùng.
   *
   * @param staffId người đang soát vé
   * @return {@code false} nếu vé này không vào được suất này
   */
  boolean markUsed(long sessionId, UUID token, long staffId) {
    return jdbc.sql(
                """
                UPDATE tickets t SET used_at = now(), used_by = :staffId
                FROM event_sessions s
                WHERE t.qr_token = :token AND t.session_id = :sessionId AND s.id = t.session_id
                  AND t.status = 'VALID' AND s.status <> 'CANCELLED' AND t.used_at IS NULL
                """)
            .param("token", token)
            .param("sessionId", sessionId)
            .param("staffId", staffId)
            .update()
        == 1;
  }

  Optional<ScannedTicket> findByToken(UUID token) {
    return jdbc.sql(
            """
            SELECT t.id, t.session_id, e.title, v.name AS venue_name, s.starts_at,
                   seats.section, seats.row_label, seats.seat_number, t.used_at,
                   (SELECT max(r.returned_at) FROM ticket_returns r
                    WHERE r.ticket_id = t.id) AS returned_at,
                   t.status = 'CANCELLED' OR s.status = 'CANCELLED' AS is_cancelled
            FROM tickets t
            JOIN event_sessions s ON s.id = t.session_id
            JOIN events e ON e.id = s.event_id
            JOIN venues v ON v.id = s.venue_id
            JOIN seats ON seats.id = t.seat_id
            WHERE t.qr_token = :token
            """)
        .param("token", token)
        .query((rs, rowNum) -> {
          return new ScannedTicket(
              rs.getLong("id"),
              rs.getLong("session_id"),
              rs.getString("title"),
              rs.getString("venue_name"),
              rs.getObject("starts_at", OffsetDateTime.class).toInstant(),
              new OrderedSeat(
                  rs.getString("section"), rs.getString("row_label"), rs.getInt("seat_number")),
              instantOrNull(rs, "used_at"),
              instantOrNull(rs, "returned_at"),
              rs.getBoolean("is_cancelled"));
        })
        .optional();
  }

  private static Instant instantOrNull(ResultSet rs, String column) throws SQLException {
    var time = rs.getObject(column, OffsetDateTime.class);
    return time == null ? null : time.toInstant();
  }

  /**
   * @param soldSeats số vé đã bán, tính cả vé đã vào
   */
  record SessionAtDoor(long id, String title, String venueName, Instant startsAt, int soldSeats) {}

  /** Các suất còn người vào, theo giờ diễn. Bắt đầu hơn 12 giờ trước thì coi như đã xong. */
  List<SessionAtDoor> findSessionsAtDoor() {
    return jdbc.sql(
            """
            SELECT s.id, e.title, v.name AS venue_name, s.starts_at,
                   (SELECT count(*) FROM tickets t
                    WHERE t.session_id = s.id AND t.status = 'VALID') AS sold_seats
            FROM event_sessions s
            JOIN events e ON e.id = s.event_id
            JOIN venues v ON v.id = s.venue_id
            WHERE s.status <> 'CANCELLED' AND s.starts_at > now() - interval '12 hours'
            ORDER BY s.starts_at, s.id
            """)
        .query((rs, rowNum) ->
            new SessionAtDoor(
                rs.getLong("id"),
                rs.getString("title"),
                rs.getString("venue_name"),
                rs.getObject("starts_at", OffsetDateTime.class).toInstant(),
                rs.getInt("sold_seats")))
        .list();
  }

  /** Rỗng nếu không có suất này. */
  Optional<Attendance> findAttendance(long sessionId) {
    return jdbc.sql(
            """
            SELECT count(t.id) AS tickets, count(t.used_at) AS admitted
            FROM event_sessions s
            LEFT JOIN tickets t ON t.session_id = s.id AND t.status = 'VALID'
            WHERE s.id = :id
            GROUP BY s.id
            """)
        .param("id", sessionId)
        .query((rs, rowNum) -> new Attendance(rs.getInt("tickets"), rs.getInt("admitted")))
        .optional();
  }
}
