package com.seatscape.stats;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Bán được bao nhiêu vé, bao nhiêu tiền, ở suất nào và khu nào. Chỉ đọc. Tiền là số nguyên đồng
 * Việt Nam.
 */
@Repository
class SalesStatsRepository {

  /** Biểu đồ theo ngày có chừng này ngày, tính cả hôm nay. */
  static final int DAYS = 30;

  /** Các suất khớp với bộ lọc, kể cả suất đã huỷ. */
  private static final String IS_CHOSEN =
      """
      ((:eventId::bigint IS NULL OR s.event_id = :eventId)
       AND (:when::text IS NULL OR (:when = 'UPCOMING') = (s.starts_at > now())))
      """;

  /**
   * Các suất được tính. Suất đã huỷ thì không: vé của nó không còn dùng được, tính vào là sai cả
   * doanh thu lẫn tỉ lệ lấp đầy.
   */
  private static final String IN_SCOPE = "(s.status <> 'CANCELLED' AND " + IS_CHOSEN + ")";

  /**
   * Đếm trên các dòng {@code seat} của view {@code session_seat_states}. Doanh thu là tiền thật
   * thu, nên phải trừ phần đã giảm, ghi ở {@code ticket}.
   */
  private static final String SALES =
      """
      count(*) AS seats,
      count(*) FILTER (WHERE seat.status = 'SOLD') AS sold,
      coalesce(sum(seat.price - coalesce(ticket.discount, 0)) FILTER (WHERE seat.status = 'SOLD'), 0) AS revenue
      """;

  private final JdbcClient jdbc;

  SalesStatsRepository(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  enum When {
    UPCOMING,
    PAST
  }

  /**
   * @param events mọi sự kiện, để chọn xem riêng một cái, không phụ thuộc đang lọc gì
   * @param sessions theo giờ diễn
   * @param sections mỗi khu của mỗi phòng một dòng, gộp mọi suất
   * @param days {@value #DAYS} ngày gần nhất theo giờ Việt Nam, ngày không bán được gì cũng có
   * @param refunds các vé đã huỷ, kể cả vé của suất đã huỷ. Mọi con số ở trên đều đã trừ phần này
   */
  record SalesStats(
      List<NamedEvent> events,
      List<SessionSales> sessions,
      List<SectionSales> sections,
      List<DaySales> days,
      Refunds refunds) {}

  /**
   * @param amount tiền đã hoàn
   */
  record Refunds(int tickets, long amount) {}

  record NamedEvent(long id, String title) {}

  /**
   * @param seats số ghế của suất, kể cả ghế đã bán
   */
  record SessionSales(
      long id,
      long eventId,
      String title,
      String venueName,
      Instant startsAt,
      int seats,
      int sold,
      long revenue) {}

  /**
   * @param seats tổng số ghế của khu này trong mọi suất. Khu 100 ghế diễn ba suất là 300.
   */
  record SectionSales(String venueName, String section, int seats, int sold, long revenue) {}

  /**
   * @param date ngày mua, không phải ngày diễn hay ngày huỷ. Vé huỷ rồi thì ngày mua nó cũng bớt
   *     đi, để cộng các ngày lại vẫn khớp với doanh thu của các suất
   */
  record DaySales(LocalDate date, int sold, long revenue) {}

  /**
   * Mọi câu truy vấn đọc cùng một thời điểm của database, để có người mua đúng lúc này thì các con
   * số vẫn khớp nhau.
   *
   * @return rỗng nếu không có sự kiện này
   */
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Optional<SalesStats> find(Long eventId, When when) {
    List<NamedEvent> events = findEvents();
    if (eventId != null && events.stream().noneMatch(event -> event.id() == eventId)) {
      return Optional.empty();
    }
    return Optional.of(
        new SalesStats(
            events,
            findSessions(eventId, when),
            findSections(eventId, when),
            findDays(eventId, when),
            findRefunds(eventId, when)));
  }

  private List<NamedEvent> findEvents() {
    return jdbc.sql("SELECT id, title FROM events ORDER BY title, id")
        .query((rs, rowNum) -> new NamedEvent(rs.getLong("id"), rs.getString("title")))
        .list();
  }

  private List<SessionSales> findSessions(Long eventId, When when) {
    return filtered(
            """
            SELECT s.id, s.event_id, e.title, v.name AS venue_name, s.starts_at, %s
            FROM event_sessions s
            JOIN events e ON e.id = s.event_id
            JOIN venues v ON v.id = s.venue_id
            JOIN session_seat_states seat ON seat.session_id = s.id
            LEFT JOIN tickets ticket ON ticket.session_id = s.id
              AND ticket.seat_id = seat.seat_id AND ticket.status = 'VALID'
            WHERE %s
            GROUP BY s.id, e.title, v.name
            ORDER BY s.starts_at, s.id
            """
                .formatted(SALES, IN_SCOPE),
            eventId,
            when)
        .query((rs, rowNum) ->
            new SessionSales(
                rs.getLong("id"),
                rs.getLong("event_id"),
                rs.getString("title"),
                rs.getString("venue_name"),
                rs.getObject("starts_at", OffsetDateTime.class).toInstant(),
                rs.getInt("seats"),
                rs.getInt("sold"),
                rs.getLong("revenue")))
        .list();
  }

  private List<SectionSales> findSections(Long eventId, When when) {
    return filtered(
            """
            SELECT v.name AS venue_name, seats.section, %s
            FROM event_sessions s
            JOIN venues v ON v.id = s.venue_id
            JOIN session_seat_states seat ON seat.session_id = s.id
            LEFT JOIN tickets ticket ON ticket.session_id = s.id
              AND ticket.seat_id = seat.seat_id AND ticket.status = 'VALID'
            JOIN seats ON seats.id = seat.seat_id
            WHERE %s
            GROUP BY v.id, seats.section
            ORDER BY v.name, v.id, min(seats.id)
            """
                .formatted(SALES, IN_SCOPE),
            eventId,
            when)
        .query((rs, rowNum) ->
            new SectionSales(
                rs.getString("venue_name"),
                rs.getString("section"),
                rs.getInt("seats"),
                rs.getInt("sold"),
                rs.getLong("revenue")))
        .list();
  }

  private List<DaySales> findDays(Long eventId, When when) {
    return filtered(
            """
            WITH today AS (SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS date),
            days AS (
              SELECT date - ago AS date FROM today, generate_series(0, :days - 1) AS ago),
            sales AS (
              SELECT (o.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS date,
                     count(*) AS sold,
                     sum(t.price - t.discount) AS revenue
              FROM tickets t
              JOIN orders o ON o.id = t.order_id
              JOIN event_sessions s ON s.id = o.session_id
              WHERE t.status = 'VALID' AND %s
              GROUP BY 1)
            SELECT date, coalesce(sold, 0) AS sold, coalesce(revenue, 0) AS revenue
            FROM days LEFT JOIN sales USING (date)
            ORDER BY date
            """
                .formatted(IN_SCOPE),
            eventId,
            when)
        .param("days", DAYS)
        .query(SalesStatsRepository::readDay)
        .list();
  }

  private Refunds findRefunds(Long eventId, When when) {
    return filtered(
            """
            SELECT count(*) AS tickets, coalesce(sum(t.price - t.discount), 0) AS amount
            FROM tickets t JOIN event_sessions s ON s.id = t.session_id
            WHERE t.status = 'CANCELLED' AND %s
            """
                .formatted(IS_CHOSEN),
            eventId,
            when)
        .query((rs, rowNum) -> new Refunds(rs.getInt("tickets"), rs.getLong("amount")))
        .single();
  }

  private static DaySales readDay(ResultSet rs, int rowNum) throws SQLException {
    return new DaySales(
        rs.getObject("date", LocalDate.class), rs.getInt("sold"), rs.getLong("revenue"));
  }

  private JdbcClient.StatementSpec filtered(String sql, Long eventId, When when) {
    return jdbc.sql(sql).param("eventId", eventId).param("when", when == null ? null : when.name());
  }
}
