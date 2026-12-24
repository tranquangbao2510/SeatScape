package com.seatscape.event;

import com.seatscape.event.EventFile.Price;
import com.seatscape.event.EventFile.Schedule;
import com.seatscape.event.RowPrices.RowPrice;
import com.seatscape.event.RowPrices.SeatRow;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.stream.IntStream;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/** Tiền là số nguyên đồng Việt Nam. */
@Repository
class EventRepository {

  /** Suất chưa diễn và chưa huỷ, kể cả suất chưa tới giờ mở bán. Khách thấy được các suất này. */
  static final String UPCOMING = "(s.status = 'ON_SALE' AND s.starts_at > statement_timestamp())";

  /** Suất đang chờ tới giờ mở bán. Dùng chung để mọi nơi hiểu "chưa mở bán" giống nhau. */
  static final String IS_WAITING_TO_OPEN =
      "(%s AND coalesce(s.sale_opens_at > statement_timestamp(), false))".formatted(UPCOMING);

  /** Suất giữ ghế được ngay lúc này. */
  static final String ON_SALE = "(%s AND NOT %s)".formatted(UPCOMING, IS_WAITING_TO_OPEN);

  /** Giờ mở bán, {@code NULL} nếu không còn phải chờ. */
  static final String OPENS_AT =
      "CASE WHEN %s THEN s.sale_opens_at END".formatted(IS_WAITING_TO_OPEN);

  /**
   * Còn bao nhiêu mili giây nữa thì mở bán, {@code NULL} nếu không còn phải chờ. Làm tròn lên, để
   * trang web đếm về 0 rồi hỏi lại thì chắc chắn đã mở.
   */
  static final String OPENS_IN_MS =
      "ceil(extract(epoch FROM %s - statement_timestamp()) * 1000)::bigint".formatted(OPENS_AT);

  /**
   * Dấu của bảng giá: số ghế, và tổng các số băm của từng cặp ghế và giá. {@code %1$s} là chỗ thêm
   * {@code OVER ()}.
   */
  private static final String PRICE_MARK =
      "(count(*) %1$s || ':' || sum(hashint8extended(price, seat_id)) %1$s)";

  private final JdbcClient jdbc;
  private final JsonMapper json;

  EventRepository(JdbcClient jdbc, JsonMapper json) {
    this.jdbc = jdbc;
    this.json = json;
  }

  /** Một sự kiện vừa đọc từ file. */
  record NamedEvent(String code, EventFile content) {}

  record EventSummary(
      long id,
      String title,
      EventType type,
      String description,
      int durationMinutes,
      List<Showing> sessions) {}

  /**
   * Một suất, chỉ có phần cần để lọc theo ngày và giá.
   *
   * @param opensAt giờ mở bán, {@code null} nếu đang bán
   */
  record Showing(Instant startsAt, long minPrice, Instant opensAt) {}

  record EventDetail(
      long id,
      String title,
      EventType type,
      String description,
      int durationMinutes,
      List<SessionSummary> sessions) {}

  /**
   * @param opensAt giờ mở bán, {@code null} nếu đang bán
   */
  record SessionSummary(
      long id,
      Instant startsAt,
      String venueName,
      long minPrice,
      long maxPrice,
      int availableSeats,
      Instant opensAt) {}

  /**
   * @param opensAt giờ mở bán, {@code null} nếu đang bán hoặc đã ngừng bán
   * @param cancelReason vì sao suất bị huỷ, {@code null} nếu không bị huỷ
   * @param revision tăng mỗi lần quản trị sửa hay huỷ suất này trên web
   */
  record SessionDetail(
      long id,
      long eventId,
      String title,
      EventType type,
      String venueName,
      Instant startsAt,
      boolean onSale,
      Instant opensAt,
      String cancelReason,
      int revision) {}

  record SeatPrice(long seatId, long price) {}

  /**
   * @param mark xem {@link #findPriceMark}
   */
  record PriceList(String mark, List<SeatPrice> seats) {}

  /**
   * @param opensAt giờ mở bán, {@code null} nếu không còn phải chờ
   */
  record AdminSession(
      long id,
      String title,
      String venueName,
      Instant startsAt,
      String status,
      Instant opensAt,
      int availableSeats,
      int heldSeats,
      int soldSeats,
      long revenue) {}

  /** Các sự kiện còn suất sắp diễn, sự kiện có suất gần nhất lên trước. */
  List<EventSummary> findUpcoming() {
    return jdbc.sql(
            """
            WITH showings AS (
              SELECT s.id, s.event_id, s.starts_at, min(seat.price) AS min_price,
                     %s AS opens_at
              FROM event_sessions s
              JOIN session_seat_states seat ON seat.session_id = s.id
              WHERE %s
              GROUP BY s.id)
            SELECT e.id, e.title, e.type, e.description, e.duration_minutes,
                   array_agg(showings.starts_at ORDER BY starts_at, showings.id) AS starts,
                   array_agg(showings.min_price ORDER BY starts_at, showings.id) AS min_prices,
                   array_agg(showings.opens_at ORDER BY starts_at, showings.id) AS opens
            FROM events e
            JOIN showings ON showings.event_id = e.id
            GROUP BY e.id
            ORDER BY min(showings.starts_at), e.id
            """
                .formatted(OPENS_AT, UPCOMING))
        .query((rs, rowNum) ->
            new EventSummary(
                rs.getLong("id"),
                rs.getString("title"),
                EventType.valueOf(rs.getString("type")),
                rs.getString("description"),
                rs.getInt("duration_minutes"),
                showings(rs)))
        .list();
  }

  private static List<Showing> showings(ResultSet rs) throws SQLException {
    Timestamp[] starts = (Timestamp[]) rs.getArray("starts").getArray();
    Long[] minPrices = (Long[]) rs.getArray("min_prices").getArray();
    Timestamp[] opens = (Timestamp[]) rs.getArray("opens").getArray();
    return IntStream.range(0, starts.length)
        .mapToObj(i ->
            new Showing(
                starts[i].toInstant(),
                minPrices[i],
                opens[i] == null ? null : opens[i].toInstant()))
        .toList();
  }

  /**
   * Sự kiện cùng các suất sắp diễn. Trong một giao dịch thì hai câu truy vấn dùng chung một kết
   * nối. Không thì mỗi yêu cầu chiếm hai kết nối, đông người là chờ nhau tới kẹt.
   */
  @Transactional(readOnly = true)
  Optional<EventDetail> findById(long id) {
    return jdbc.sql("SELECT * FROM events WHERE id = :id")
        .param("id", id)
        .query((rs, rowNum) ->
            new EventDetail(
                rs.getLong("id"),
                rs.getString("title"),
                EventType.valueOf(rs.getString("type")),
                rs.getString("description"),
                rs.getInt("duration_minutes"),
                findUpcomingSessions(id)))
        .optional();
  }

  private List<SessionSummary> findUpcomingSessions(long eventId) {
    return jdbc.sql(
            """
            SELECT s.id, s.starts_at, v.name AS venue_name,
                   min(seat.price) AS min_price,
                   max(seat.price) AS max_price,
                   count(*) FILTER (WHERE seat.status = 'AVAILABLE') AS available_seats,
                   %s AS opens_at
            FROM event_sessions s
            JOIN venues v ON v.id = s.venue_id
            JOIN session_seat_states seat ON seat.session_id = s.id
            WHERE s.event_id = :eventId AND %s
            GROUP BY s.id, v.name
            ORDER BY s.starts_at, s.id
            """
                .formatted(OPENS_AT, UPCOMING))
        .param("eventId", eventId)
        .query((rs, rowNum) ->
            new SessionSummary(
                rs.getLong("id"),
                instant(rs, "starts_at"),
                rs.getString("venue_name"),
                rs.getLong("min_price"),
                rs.getLong("max_price"),
                rs.getInt("available_seats"),
                nullableInstant(rs, "opens_at")))
        .list();
  }

  /** Cả suất đã diễn hoặc đã huỷ, để người có vé vẫn xem lại được. */
  Optional<SessionDetail> findSession(long id) {
    return jdbc.sql(
            """
            SELECT s.id, s.event_id, e.title, e.type, v.name AS venue_name, s.starts_at,
                   s.cancel_reason, s.revision, %s AS on_sale, %s AS opens_at
            FROM event_sessions s
            JOIN events e ON e.id = s.event_id
            JOIN venues v ON v.id = s.venue_id
            WHERE s.id = :id
            """
                .formatted(ON_SALE, OPENS_AT))
        .param("id", id)
        .query((rs, rowNum) ->
            new SessionDetail(
                rs.getLong("id"),
                rs.getLong("event_id"),
                rs.getString("title"),
                EventType.valueOf(rs.getString("type")),
                rs.getString("venue_name"),
                instant(rs, "starts_at"),
                rs.getBoolean("on_sale"),
                nullableInstant(rs, "opens_at"),
                rs.getString("cancel_reason"),
                rs.getInt("revision")))
        .optional();
  }

  Optional<String> findVenueCode(long sessionId) {
    return jdbc.sql(
            """
            SELECT v.code
            FROM event_sessions s JOIN venues v ON v.id = s.venue_id
            WHERE s.id = :id
            """)
        .param("id", sessionId)
        .query(String.class)
        .optional();
  }

  /**
   * Một dấu nhỏ, có ghế nào thêm, bớt hay đổi giá thì dấu đổi theo. Tính từ chính các giá đang lưu,
   * nên giá bị đổi bằng cách nào cũng nhận ra. Trong database thì tính nhanh hơn gửi cả bảng giá đi
   * khoảng ba lần, chưa kể đổi thành JSON.
   *
   * @return rỗng nếu không có suất này
   */
  Optional<String> findPriceMark(long sessionId) {
    return jdbc.sql(
            """
            SELECT %s FROM session_seat_states WHERE session_id = :id HAVING count(*) > 0
            """
                .formatted(PRICE_MARK.formatted("")))
        .param("id", sessionId)
        .query(String.class)
        .optional();
  }

  /** Bảng giá kèm dấu của chính nó. Rỗng nếu không có suất này. */
  Optional<PriceList> findPriceList(long sessionId) {
    record Row(String mark, SeatPrice seat) {}
    List<Row> rows =
        jdbc.sql(
                """
                SELECT seat_id, price, %s AS mark
                FROM session_seat_states
                WHERE session_id = :id
                ORDER BY seat_id
                """
                    .formatted(PRICE_MARK.formatted("OVER ()")))
            .param("id", sessionId)
            .query((rs, rowNum) ->
                new Row(
                    rs.getString("mark"),
                    new SeatPrice(rs.getLong("seat_id"), rs.getLong("price"))))
            .list();
    return rows.isEmpty()
        ? Optional.empty()
        : Optional.of(new PriceList(rows.getFirst().mark(), rows.stream().map(Row::seat).toList()));
  }

  /** Rỗng nếu không có suất này. */
  List<SeatPrice> findPrices(long sessionId) {
    return findPriceList(sessionId).map(PriceList::seats).orElse(List.of());
  }

  /** Các suất sắp diễn và vừa diễn trong bảy ngày qua. */
  List<AdminSession> findForAdmin() {
    return jdbc.sql(
            """
            SELECT s.id, e.title, v.name AS venue_name, s.starts_at, s.status,
                   %s AS opens_at,
                   count(*) FILTER (WHERE seat.status = 'AVAILABLE') AS available_seats,
                   count(*) FILTER (WHERE seat.status = 'HELD') AS held_seats,
                   count(*) FILTER (WHERE seat.status = 'SOLD') AS sold_seats,
                   coalesce(sum(seat.price - coalesce(ticket.discount, 0))
                            FILTER (WHERE seat.status = 'SOLD'), 0) AS revenue
            FROM event_sessions s
            JOIN events e ON e.id = s.event_id
            JOIN venues v ON v.id = s.venue_id
            JOIN session_seat_states seat ON seat.session_id = s.id
            LEFT JOIN tickets ticket ON ticket.session_id = s.id
              AND ticket.seat_id = seat.seat_id AND ticket.status = 'VALID'
            WHERE s.starts_at > now() - interval '7 days'
            GROUP BY s.id, e.title, v.name
            ORDER BY s.starts_at, s.id
            """
                .formatted(OPENS_AT))
        .query((rs, rowNum) ->
            new AdminSession(
                rs.getLong("id"),
                rs.getString("title"),
                rs.getString("venue_name"),
                instant(rs, "starts_at"),
                rs.getString("status"),
                nullableInstant(rs, "opens_at"),
                rs.getInt("available_seats"),
                rs.getInt("held_seats"),
                rs.getInt("sold_seats"),
                rs.getLong("revenue")))
        .list();
  }

  /**
   * Lưu được hết các sự kiện, hoặc không sự kiện nào. Suất sắp tới không còn trong lịch thì bị bỏ,
   * trừ khi đã có người giữ ghế hoặc đặt vé. Cái gì quản trị đã sửa trên web thì file không đụng
   * tới.
   */
  @Transactional
  void saveAll(List<NamedEvent> events, Instant now) {
    // Backend nhận yêu cầu từ trước khi nạp xong. Ai bấm giữ ghế lúc này thì chờ một chút, để không
    // giữ ghế của suất sắp bị bỏ, và không khoá ghế chéo thứ tự với các câu ở dưới.
    jdbc.sql("LOCK TABLE session_seats IN EXCLUSIVE MODE").update();
    for (NamedEvent event : events) {
      try {
        save(event, now);
      } catch (IllegalArgumentException e) {
        throw new IllegalStateException(event.code() + ".json: " + e.getMessage(), e);
      }
    }
    followRooms();
    requireNoOverlap(now);
  }

  /** Chỉ xét các suất do file sinh ra. Suất quản trị sửa trên web thì đã xét lúc lưu. */
  private void requireNoOverlap(Instant now) {
    jdbc.sql(
            """
            WITH upcoming AS (
              SELECT s.id, s.venue_id, e.title, s.starts_at,
                     s.starts_at + e.duration_minutes * interval '1 minute' AS ends_at
              FROM event_sessions s JOIN events e ON e.id = s.event_id
              WHERE s.status = 'ON_SALE' AND s.starts_at > :now AND NOT s.managed_on_web)
            SELECT format('%s lúc %s và %s lúc %s bị chồng giờ trong cùng một phòng',
                          a.title, to_char(a.starts_at AT TIME ZONE :zone, 'HH24:MI DD/MM/YYYY'),
                          b.title, to_char(b.starts_at AT TIME ZONE :zone, 'HH24:MI DD/MM/YYYY'))
            FROM upcoming a
            JOIN upcoming b
              ON b.venue_id = a.venue_id AND b.id <> a.id
             AND b.starts_at >= a.starts_at AND b.starts_at < a.ends_at
            ORDER BY a.starts_at
            LIMIT 1
            """)
        .param("now", now.atOffset(ZoneOffset.UTC))
        .param("zone", EventFile.VIETNAM.getId())
        .query(String.class)
        .optional()
        .ifPresent(overlap -> {
          throw new IllegalStateException(overlap);
        });
  }

  private void save(NamedEvent event, Instant now) {
    EventFile content = event.content();
    jdbc.sql(
            """
            INSERT INTO events (code, title, type, description, duration_minutes)
            VALUES (:code, :title, :type, :description, :duration)
            ON CONFLICT (code) DO UPDATE
            SET title = excluded.title,
                type = excluded.type,
                description = excluded.description,
                duration_minutes = excluded.duration_minutes
            WHERE NOT events.managed_on_web
            """)
        .param("code", event.code())
        .param("title", content.title())
        .param("type", content.type().name())
        .param("description", content.description())
        .param("duration", content.durationMinutes())
        .update();
    long eventId =
        jdbc.sql("SELECT id FROM events WHERE code = :code")
            .param("code", event.code())
            .query(Long.class)
            .single();
    dropUnscheduled(eventId, content.schedules(), now);
    for (Schedule schedule : content.schedules()) {
      save(eventId, schedule, now);
    }
  }

  private void dropUnscheduled(long eventId, List<Schedule> schedules, Instant now) {
    List<String> venues = new ArrayList<>();
    List<String> starts = new ArrayList<>();
    for (Schedule schedule : schedules) {
      for (Instant start : schedule.startsAfter(now)) {
        venues.add(schedule.venue());
        starts.add(start.toString());
      }
    }
    Long[] dropped =
        jdbc.sql(
                """
                SELECT s.id
                FROM event_sessions s JOIN venues v ON v.id = s.venue_id
                WHERE s.event_id = :eventId AND s.starts_at > :now AND NOT s.managed_on_web
                  AND (v.code, s.starts_at) NOT IN (
                    SELECT * FROM unnest(:venues::text[], :starts::text[]::timestamptz[]))
                  AND NOT EXISTS (SELECT FROM orders WHERE session_id = s.id)
                  AND NOT EXISTS (
                    SELECT FROM session_seat_states
                    WHERE session_id = s.id AND status <> 'AVAILABLE')
                """)
            .param("eventId", eventId)
            .param("now", now.atOffset(ZoneOffset.UTC))
            .param("venues", venues.toArray(String[]::new))
            .param("starts", starts.toArray(String[]::new))
            .query(Long.class)
            .list()
            .toArray(Long[]::new);
    jdbc.sql("DELETE FROM session_seats WHERE session_id = ANY(:ids)")
        .param("ids", dropped)
        .update();
    jdbc.sql("DELETE FROM event_sessions WHERE id = ANY(:ids)").param("ids", dropped).update();
  }

  private void save(long eventId, Schedule schedule, Instant now) {
    long venueId =
        findVenueId(schedule.venue())
            .orElseThrow(() -> new IllegalArgumentException("không có phòng " + schedule.venue()));
    List<Price> planPrices = findPlanPrices(venueId);
    if (!planPrices.isEmpty() && !schedule.prices().isEmpty()) {
      throw new IllegalArgumentException(
          "giá vé ở %s đi theo sơ đồ, không ghi trong lịch".formatted(schedule.venue()));
    }
    List<RowPrice> prices =
        RowPrices.resolve(findRows(venueId), planPrices.isEmpty() ? schedule.prices() : planPrices);
    for (Instant startsAt : dropTaken(eventId, venueId, schedule.startsAfter(now))) {
      savePrices(findOrCreateSession(eventId, venueId, startsAt), venueId, prices);
    }
  }

  /**
   * Bỏ ra những giờ mà quản trị đã dời hoặc xoá suất, và những giờ phòng đã có suất quản trị sửa
   * trên web. Lịch trong file lặp lại mỗi ngày, nên chuyện đụng giờ là bình thường, không phải lỗi.
   */
  private List<Instant> dropTaken(long eventId, long venueId, List<Instant> starts) {
    return jdbc.sql(
            """
            SELECT start
            FROM events mine, unnest(:starts::text[]::timestamptz[]) AS start
            WHERE mine.id = :eventId
              AND NOT EXISTS (
                SELECT FROM dropped_showtimes
                WHERE event_id = :eventId AND venue_id = :venueId AND starts_at = start)
              AND NOT EXISTS (
                SELECT FROM event_sessions s JOIN events e ON e.id = s.event_id
                WHERE s.venue_id = :venueId AND s.managed_on_web AND %s)
            ORDER BY start
            """
                .formatted(overlaps("mine.duration_minutes")))
        .param("eventId", eventId)
        .param("venueId", venueId)
        .param("starts", texts(starts))
        .query((rs, rowNum) -> instant(rs, "start"))
        .list();
  }

  /**
   * Suất {@code s} của sự kiện {@code e} có chiếm phòng lúc một suất khác bắt đầu từ {@code start}
   * không. Kết thúc đúng lúc suất kia bắt đầu thì không tính. Suất đã huỷ thì không chiếm phòng.
   *
   * @param minutes câu SQL cho ra thời lượng của suất kia
   */
  static String overlaps(String minutes) {
    return """
    (s.status = 'ON_SALE'
     AND s.starts_at < start + %s * interval '1 minute'
     AND s.starts_at + e.duration_minutes * interval '1 minute' > start)
    """
        .formatted(minutes);
  }

  static String[] texts(List<Instant> times) {
    return times.stream().map(Instant::toString).toArray(String[]::new);
  }

  /**
   * Sơ đồ sân vừa đổi: thêm ghế mới vào các suất sắp diễn, và tính lại giá những ghế còn trống.
   * Suất có giá đặt riêng thì giữ giá đó. Phải khoá bảng {@code session_seats} trước.
   */
  @Transactional(propagation = Propagation.MANDATORY)
  void followPlan(String venueCode) {
    follow(findVenueId(venueCode).orElseThrow(), "true");
  }

  /**
   * File phòng có thể vừa thêm ghế. Suất sửa trên web không có trong lịch nào để thêm ghế cho nó.
   */
  private void followRooms() {
    jdbc.sql("SELECT DISTINCT venue_id FROM event_sessions s WHERE managed_on_web AND " + UPCOMING)
        .query(Long.class)
        .list()
        .forEach(venueId -> follow(venueId, "managed_on_web"));
  }

  private void follow(long venueId, String condition) {
    record Session(long id, List<Price> prices) {}
    List<SeatRow> rows = findRows(venueId);
    List<Price> planPrices = findPlanPrices(venueId);
    jdbc.sql(
            "SELECT id, prices FROM event_sessions s WHERE venue_id = :venueId AND %s AND %s"
                .formatted(condition, UPCOMING))
        .param("venueId", venueId)
        .query((rs, rowNum) -> new Session(rs.getLong("id"), readPrices(rs.getString("prices"))))
        .list()
        .forEach(session ->
            savePrices(
                session.id(), venueId, RowPrices.follow(rows, session.prices(), planPrices)));
  }

  private List<Price> readPrices(String prices) {
    return prices == null ? List.of() : List.of(json.readValue(prices, Price[].class));
  }

  Optional<Long> findVenueId(String code) {
    return jdbc.sql("SELECT id FROM venues WHERE code = :code")
        .param("code", code)
        .query(Long.class)
        .optional();
  }

  List<SeatRow> findRows(long venueId) {
    return jdbc.sql(
            "SELECT DISTINCT section, row_label FROM seats WHERE venue_id = :venueId AND is_active")
        .param("venueId", venueId)
        .query((rs, rowNum) -> new SeatRow(rs.getString("section"), rs.getString("row_label")))
        .list();
  }

  /** Rỗng nếu phòng không cho ban tổ chức tự chỉnh. */
  List<Price> findPlanPrices(long venueId) {
    return jdbc.sql(
            """
            SELECT section, price::bigint
            FROM venues, jsonb_each_text(section_prices) AS prices (section, price)
            WHERE id = :venueId
            """)
        .param("venueId", venueId)
        .query((rs, rowNum) -> new Price(rs.getString("section"), List.of(), rs.getLong("price")))
        .list();
  }

  private long findOrCreateSession(long eventId, long venueId, Instant startsAt) {
    OffsetDateTime time = startsAt.atOffset(ZoneOffset.UTC);
    Optional<Long> existing =
        jdbc.sql(
                """
                SELECT id FROM event_sessions
                WHERE event_id = :eventId AND venue_id = :venueId AND starts_at = :startsAt
                """)
            .param("eventId", eventId)
            .param("venueId", venueId)
            .param("startsAt", time)
            .query(Long.class)
            .optional();
    if (existing.isPresent()) return existing.get();
    try {
      return jdbc.sql(
              """
              INSERT INTO event_sessions (event_id, venue_id, starts_at)
              VALUES (:eventId, :venueId, :startsAt)
              RETURNING id
              """)
          .param("eventId", eventId)
          .param("venueId", venueId)
          .param("startsAt", time)
          .query(Long.class)
          .single();
    } catch (DuplicateKeyException e) {
      throw new IllegalArgumentException("phòng đã có sự kiện khác lúc " + startsAt, e);
    }
  }

  /**
   * Thêm ghế còn thiếu và cập nhật giá niêm yết. Ghế đang có người giữ hoặc đã bán thì vẫn theo giá
   * đã chốt với người đó.
   */
  void savePrices(long sessionId, long venueId, List<RowPrice> prices) {
    String priceOfSeats =
        """
        unnest(:sections::text[], :rows::text[], :prices::bigint[])
          AS prices (section, row_label, price)
        JOIN seats USING (section, row_label)
        """;
    // Hai câu riêng, không gộp bằng DO UPDATE: DO UPDATE khoá mọi ghế kể cả ghế không đổi gì.
    for (String sql :
        List.of(
            """
            INSERT INTO session_seats (session_id, seat_id, price, list_price)
            SELECT :sessionId, seats.id, prices.price, prices.price
            FROM %s
            WHERE seats.venue_id = :venueId AND seats.is_active
            ON CONFLICT (session_id, seat_id) DO NOTHING
            """,
            """
            UPDATE session_seats
            SET list_price = prices.price
            FROM %s
            WHERE seats.venue_id = :venueId AND seats.is_active
              AND session_seats.session_id = :sessionId
              AND session_seats.seat_id = seats.id
              AND session_seats.list_price <> prices.price
            """)) {
      jdbc.sql(sql.formatted(priceOfSeats))
          .param("sessionId", sessionId)
          .param("venueId", venueId)
          .param("sections", prices.stream().map(RowPrice::section).toArray(String[]::new))
          .param("rows", prices.stream().map(RowPrice::row).toArray(String[]::new))
          .param("prices", prices.stream().map(RowPrice::price).toArray(Long[]::new))
          .update();
    }
  }

  static Instant instant(ResultSet rs, String column) throws SQLException {
    return rs.getObject(column, OffsetDateTime.class).toInstant();
  }

  static Instant nullableInstant(ResultSet rs, String column) throws SQLException {
    return rs.getObject(column) == null ? null : instant(rs, column);
  }
}
