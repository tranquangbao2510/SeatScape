package com.seatscape.order;

import com.seatscape.order.OrderRepository.OrderedSeat;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Vé đã vào cửa, và nhật ký các lần trả vé quét nhầm. */
@Repository
class TicketReturnRepository {

  private final JdbcClient jdbc;

  TicketReturnRepository(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  /**
   * @param admitted các vé đang ở trạng thái đã dùng, mới quét lên trước
   * @param returned các lần trả vé, mới trả lên trước
   */
  record DoorLog(List<Admission> admitted, List<TicketReturn> returned) {}

  /**
   * @param usedBy email người quét, {@code null} nếu vé được quét từ trước khi app ghi lại
   */
  record Admission(long ticketId, OrderedSeat seat, Instant usedAt, String usedBy) {}

  /**
   * @param admission lần quét nhầm
   * @param returnedBy email quản trị đã trả
   */
  record TicketReturn(Admission admission, Instant returnedAt, String returnedBy, String reason) {}

  /**
   * Trả vé và ghi nhật ký trong cùng một câu lệnh, nên không có lần trả nào mà không để lại dấu.
   *
   * @return {@code false} nếu vé không phải đang ở đúng lần quét {@code usedAt} của suất này
   */
  boolean giveBack(long sessionId, long ticketId, Instant usedAt, String reason, long adminId) {
    return jdbc.sql(
                """
                WITH mistaken AS (
                  SELECT t.id, t.used_at, t.used_by
                  FROM tickets t JOIN event_sessions s ON s.id = t.session_id
                  WHERE t.id = :ticketId AND t.session_id = :sessionId AND t.used_at = :usedAt
                    AND t.status = 'VALID' AND s.status <> 'CANCELLED'
                  FOR UPDATE OF t),
                freed AS (
                  UPDATE tickets t SET used_at = NULL, used_by = NULL
                  FROM mistaken WHERE t.id = mistaken.id)
                INSERT INTO ticket_returns (ticket_id, used_at, used_by, returned_by, reason)
                SELECT id, used_at, used_by, :adminId, :reason FROM mistaken
                """)
            .param("ticketId", ticketId)
            .param("sessionId", sessionId)
            .param("usedAt", usedAt.atOffset(ZoneOffset.UTC))
            .param("adminId", adminId)
            .param("reason", reason)
            .update()
        == 1;
  }

  /** Rỗng nếu không có suất này. */
  Optional<DoorLog> findLog(long sessionId) {
    boolean exists =
        jdbc.sql("SELECT EXISTS (SELECT 1 FROM event_sessions WHERE id = :id)")
            .param("id", sessionId)
            .query(Boolean.class)
            .single();
    return exists
        ? Optional.of(new DoorLog(findAdmitted(sessionId), findReturned(sessionId)))
        : Optional.empty();
  }

  private List<Admission> findAdmitted(long sessionId) {
    return jdbc.sql(
            """
            SELECT t.id AS ticket_id, seats.section, seats.row_label, seats.seat_number,
                   t.used_at, scanner.email AS used_by
            FROM tickets t
            JOIN seats ON seats.id = t.seat_id
            LEFT JOIN users scanner ON scanner.id = t.used_by
            WHERE t.session_id = :id AND t.status = 'VALID' AND t.used_at IS NOT NULL
            ORDER BY t.used_at DESC, t.id DESC
            """)
        .param("id", sessionId)
        .query(TicketReturnRepository::readAdmission)
        .list();
  }

  private List<TicketReturn> findReturned(long sessionId) {
    return jdbc.sql(
            """
            SELECT r.ticket_id, seats.section, seats.row_label, seats.seat_number,
                   r.used_at, scanner.email AS used_by,
                   r.returned_at, admin.email AS returned_by, r.reason
            FROM ticket_returns r
            JOIN tickets t ON t.id = r.ticket_id
            JOIN seats ON seats.id = t.seat_id
            JOIN users admin ON admin.id = r.returned_by
            LEFT JOIN users scanner ON scanner.id = r.used_by
            WHERE t.session_id = :id
            ORDER BY r.returned_at DESC, r.id DESC
            """)
        .param("id", sessionId)
        .query((rs, rowNum) ->
            new TicketReturn(
                readAdmission(rs, rowNum),
                rs.getObject("returned_at", OffsetDateTime.class).toInstant(),
                rs.getString("returned_by"),
                rs.getString("reason")))
        .list();
  }

  private static Admission readAdmission(ResultSet rs, int rowNum) throws SQLException {
    return new Admission(
        rs.getLong("ticket_id"),
        new OrderedSeat(
            rs.getString("section"), rs.getString("row_label"), rs.getInt("seat_number")),
        rs.getObject("used_at", OffsetDateTime.class).toInstant(),
        rs.getString("used_by"));
  }
}
