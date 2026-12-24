package com.seatscape.event;

import com.seatscape.event.EventFile.Price;
import com.seatscape.event.ProgrammeController.EventInfo;
import com.seatscape.event.ProgrammeController.NewSessions;
import com.seatscape.event.ProgrammeController.SessionInfo;
import com.seatscape.event.RowPrices.RowPrice;
import com.seatscape.venue.SeatingPlan;
import java.sql.Types;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Quản trị tạo và sửa sự kiện, suất diễn trên web. Tiền là số nguyên đồng Việt Nam.
 *
 * <p>Mỗi lần ghi đều khoá theo thứ tự: bảng {@code session_seats} trước, {@code event_sessions}
 * sau, giống lúc nạp file và lúc lưu sơ đồ sân. Khoá {@code event_sessions} thì mỗi lúc chỉ một
 * người sửa lịch, nên kiểm tra chồng giờ xong là chắc.
 */
@Repository
public class ProgrammeRepository {

  private static final Duration FARTHEST = Duration.ofDays(366);
  private static final DateTimeFormatter WHEN =
      DateTimeFormatter.ofPattern("HH:mm 'ngày' dd/MM/yyyy").withZone(EventFile.VIETNAM);

  /** Suất {@code s} có ghế đang giữ hay đã bán, hoặc có đơn, kể cả đơn không trả được tiền. */
  private static final String HAS_BUYERS =
      """
      (EXISTS (SELECT FROM orders WHERE session_id = s.id)
       OR EXISTS (SELECT FROM session_seat_states
                  WHERE session_id = s.id AND status <> 'AVAILABLE'))
      """;

  private final JdbcClient jdbc;
  private final EventRepository events;
  private final JsonMapper json;
  private final Duration away;

  ProgrammeRepository(
      JdbcClient jdbc,
      EventRepository events,
      JsonMapper json,
      @Value("${seatscape.queue.away}") Duration away) {
    this.jdbc = jdbc;
    this.events = events;
    this.json = json;
    this.away = away;
  }

  /**
   * @param nextStartsAt {@code null} nếu không còn suất nào sắp diễn
   */
  record EventRow(
      long id, String title, EventType type, int upcomingSessions, Instant nextStartsAt) {}

  /**
   * @param sessions các suất sắp diễn
   */
  record ManagedEvent(
      long id,
      String title,
      EventType type,
      String description,
      int durationMinutes,
      List<ManagedSession> sessions) {}

  /**
   * @param saleOpensAt giờ mở bán đã hẹn, kể cả khi đã qua. {@code null} là bán ngay từ đầu
   * @param isOpen đã tới giờ mở bán
   * @param prices giá đang niêm yết, giá chung của khu đứng trước giá riêng của các hàng
   * @param followsPlan giá đi theo sơ đồ sân, đổi sơ đồ là đổi theo
   * @param hasBuyers đã có người giữ ghế hoặc đặt vé, nên chỉ còn đổi được giá hoặc huỷ
   * @param soldSeats số vé còn hiệu lực, là số vé phải hoàn nếu huỷ suất
   * @param revenue số tiền phải hoàn nếu huỷ suất
   */
  record ManagedSession(
      long id,
      String venueCode,
      String venueName,
      Instant startsAt,
      Instant saleOpensAt,
      boolean isOpen,
      List<Price> prices,
      boolean followsPlan,
      boolean hasBuyers,
      int soldSeats,
      long revenue) {}

  /**
   * @param planPrices giá từng khu trong sơ đồ, rỗng nếu không phải sân tự chỉnh
   */
  record Room(
      String code,
      String name,
      int seatCount,
      List<RoomSection> sections,
      List<Price> planPrices) {}

  /**
   * @param rows tên các hàng, từ gần sân khấu ra xa
   */
  record RoomSection(String code, List<String> rows) {}

  /** Sự kiện còn suất sắp diễn thì đứng trước, theo suất gần nhất. */
  List<EventRow> findEvents() {
    return jdbc.sql(
            """
            SELECT e.id, e.title, e.type, count(s.id) AS upcoming, min(s.starts_at) AS next_starts_at
            FROM events e LEFT JOIN event_sessions s ON s.event_id = e.id AND %s
            GROUP BY e.id
            ORDER BY next_starts_at NULLS LAST, e.id DESC
            """
                .formatted(EventRepository.UPCOMING))
        .query((rs, rowNum) ->
            new EventRow(
                rs.getLong("id"),
                rs.getString("title"),
                EventType.valueOf(rs.getString("type")),
                rs.getInt("upcoming"),
                rs.getObject("next_starts_at") == null
                    ? null
                    : EventRepository.instant(rs, "next_starts_at")))
        .list();
  }

  @Transactional(readOnly = true)
  Optional<ManagedEvent> findEvent(long id) {
    return jdbc.sql("SELECT * FROM events WHERE id = :id")
        .param("id", id)
        .query((rs, rowNum) ->
            new ManagedEvent(
                rs.getLong("id"),
                rs.getString("title"),
                EventType.valueOf(rs.getString("type")),
                rs.getString("description"),
                rs.getInt("duration_minutes"),
                findSessions(id)))
        .optional();
  }

  private List<ManagedSession> findSessions(long eventId) {
    Map<Long, List<RowPrice>> prices = new LinkedHashMap<>();
    jdbc.sql(
            """
            SELECT s.id, seats.section, seats.row_label, max(seat.list_price) AS price
            FROM event_sessions s
            JOIN session_seats seat ON seat.session_id = s.id
            JOIN seats ON seats.id = seat.seat_id
            WHERE s.event_id = :eventId AND %s
            GROUP BY s.id, seats.section, seats.row_label
            ORDER BY s.id, min(min(seats.id)) OVER (PARTITION BY s.id, seats.section),
                     length(seats.row_label), seats.row_label
            """
                .formatted(EventRepository.UPCOMING))
        .param("eventId", eventId)
        .query(rs -> {
          prices
              .computeIfAbsent(rs.getLong("id"), id -> new ArrayList<>())
              .add(
                  new RowPrice(
                      rs.getString("section"), rs.getString("row_label"), rs.getLong("price")));
        });
    return jdbc.sql(
            """
            SELECT s.id, v.code, v.name, s.starts_at, s.sale_opens_at, %s AS is_open,
                   v.section_prices IS NOT NULL AND s.prices IS NULL AS follows_plan,
                   %s AS has_buyers, sales.sold_seats, sales.revenue
            FROM event_sessions s
            JOIN venues v ON v.id = s.venue_id
            CROSS JOIN LATERAL (
              SELECT count(*) AS sold_seats, coalesce(sum(price - discount), 0) AS revenue
              FROM tickets WHERE session_id = s.id AND status = 'VALID') AS sales
            WHERE s.event_id = :eventId AND %s
            ORDER BY s.starts_at, s.id
            """
                .formatted(EventRepository.ON_SALE, HAS_BUYERS, EventRepository.UPCOMING))
        .param("eventId", eventId)
        .query((rs, rowNum) ->
            new ManagedSession(
                rs.getLong("id"),
                rs.getString("code"),
                rs.getString("name"),
                EventRepository.instant(rs, "starts_at"),
                EventRepository.nullableInstant(rs, "sale_opens_at"),
                rs.getBoolean("is_open"),
                RowPrices.summarize(prices.getOrDefault(rs.getLong("id"), List.of())),
                rs.getBoolean("follows_plan"),
                rs.getBoolean("has_buyers"),
                rs.getInt("sold_seats"),
                rs.getLong("revenue")))
        .list();
  }

  @Transactional(readOnly = true)
  List<Room> findRooms() {
    record Row(String venue, String section, String row) {}
    List<Row> rows =
        jdbc.sql(
                """
                SELECT v.code, seats.section, seats.row_label
                FROM seats JOIN venues v ON v.id = seats.venue_id
                WHERE is_active
                GROUP BY v.code, seats.section, seats.row_label
                ORDER BY min(min(seats.id)) OVER (PARTITION BY v.code, seats.section),
                         length(seats.row_label), seats.row_label
                """)
            .query((rs, rowNum) ->
                new Row(rs.getString("code"), rs.getString("section"), rs.getString("row_label")))
            .list();
    return jdbc.sql(
            """
            SELECT id, code, name,
                   (SELECT count(*) FROM seats WHERE venue_id = venues.id AND is_active) AS seat_count
            FROM venues
            ORDER BY name
            """)
        .query((rs, rowNum) -> {
          String code = rs.getString("code");
          Map<String, List<String>> sections = new LinkedHashMap<>();
          for (Row row : rows) {
            if (row.venue().equals(code)) {
              sections.computeIfAbsent(row.section(), name -> new ArrayList<>()).add(row.row());
            }
          }
          return new Room(
              code,
              rs.getString("name"),
              rs.getInt("seat_count"),
              sections.entrySet().stream()
                  .map(section -> new RoomSection(section.getKey(), section.getValue()))
                  .toList(),
              events.findPlanPrices(rs.getLong("id")));
        })
        .list();
  }

  long createEvent(EventInfo info) {
    return jdbc.sql(
            """
            INSERT INTO events (title, type, description, duration_minutes, managed_on_web)
            VALUES (:title, :type, :description, :duration, true)
            RETURNING id
            """)
        .param("title", info.title().strip())
        .param("type", info.type().name())
        .param("description", info.description().strip())
        .param("duration", info.durationMinutes())
        .query(Long.class)
        .single();
  }

  /**
   * @return {@code false} nếu không có sự kiện này
   * @throws ProgrammeConflictException nếu dài hơn thì lấn sang suất sau trong cùng phòng
   */
  @Transactional
  boolean changeEvent(long id, EventInfo info) {
    lockSchedule();
    record Upcoming(long id, long venueId, Instant startsAt) {}
    List<Upcoming> sessions =
        jdbc.sql(
                """
                SELECT id, venue_id, starts_at FROM event_sessions s
                WHERE event_id = :id AND %s
                ORDER BY starts_at
                """
                    .formatted(EventRepository.UPCOMING))
            .param("id", id)
            .query((rs, rowNum) ->
                new Upcoming(
                    rs.getLong("id"),
                    rs.getLong("venue_id"),
                    EventRepository.instant(rs, "starts_at")))
            .list();
    Long[] ids = sessions.stream().map(Upcoming::id).toArray(Long[]::new);
    sessions.stream()
        .map(Upcoming::venueId)
        .distinct()
        .forEach(venueId ->
            requireFree(
                venueId,
                sessions.stream()
                    .filter(session -> session.venueId() == venueId)
                    .map(Upcoming::startsAt)
                    .toList(),
                info.durationMinutes(),
                ids));
    return jdbc.sql(
                """
                UPDATE events
                SET title = :title, type = :type, description = :description,
                    duration_minutes = :duration, managed_on_web = true
                WHERE id = :id
                """)
            .param("title", info.title().strip())
            .param("type", info.type().name())
            .param("description", info.description().strip())
            .param("duration", info.durationMinutes())
            .param("id", id)
            .update()
        > 0;
  }

  /**
   * @return {@code false} nếu không có sự kiện này
   * @throws ProgrammeConflictException nếu phòng đang bận vào một trong các giờ đó
   * @throws IllegalArgumentException nếu sai giờ, sai phòng hoặc sai giá
   */
  @Transactional
  boolean addSessions(long eventId, NewSessions request) {
    // Không cản người đang giữ ghế ở các suất khác, chỉ chờ người đang lưu sơ đồ sân.
    jdbc.sql("LOCK TABLE session_seats IN ROW EXCLUSIVE MODE").update();
    lockSchedule();
    Optional<Integer> duration =
        jdbc.sql("SELECT duration_minutes FROM events WHERE id = :id")
            .param("id", eventId)
            .query(Integer.class)
            .optional();
    if (duration.isEmpty()) return false;

    List<Instant> starts = request.startsAt().stream().map(this::toStart).sorted().toList();
    Instant opensAt = toInstant(request.saleOpensAt());
    requireUsableOpening(opensAt, starts.getFirst());
    long venueId = findVenue(request.venueCode());
    List<RowPrice> prices = resolve(venueId, request.prices());
    requireFree(venueId, starts, duration.get(), new Long[0]);
    for (Instant start : starts) {
      long sessionId =
          jdbc.sql(
                  """
                  INSERT INTO event_sessions
                    (event_id, venue_id, starts_at, sale_opens_at, prices, managed_on_web)
                  VALUES (:eventId, :venueId, :start, :opensAt, :prices::jsonb, true)
                  RETURNING id
                  """)
              .param("eventId", eventId)
              .param("venueId", venueId)
              .param("start", start.atOffset(ZoneOffset.UTC))
              .param("opensAt", toParam(opensAt), Types.TIMESTAMP_WITH_TIMEZONE)
              .param("prices", toJson(request.prices()))
              .query(Long.class)
              .single();
      events.savePrices(sessionId, venueId, prices);
    }
    return true;
  }

  /**
   * Đổi giá thì lúc nào cũng được, ghế đang giữ và đã bán vẫn theo giá đã chốt. Đổi giờ diễn, giờ
   * mở bán hay phòng thì phải chưa có ai giữ ghế hoặc đặt vé.
   *
   * @return {@code false} nếu không có suất này
   * @throws ProgrammeConflictException nếu không sửa được như vậy
   * @throws IllegalArgumentException nếu sai giờ, sai phòng hoặc sai giá
   */
  @Transactional
  boolean changeSession(long id, SessionInfo request) {
    Optional<Editable> found = lockForChange(id);
    if (found.isEmpty()) return false;
    Editable session = found.get();
    long venueId = findVenue(request.venueCode());
    List<RowPrice> prices = resolve(venueId, request.prices());
    boolean isNewRoom = venueId != session.venueId();
    Instant start = toInstant(request.startsAt());
    Instant opensAt = toInstant(request.saleOpensAt());
    boolean isMoved = isNewRoom || !start.equals(session.startsAt());
    boolean isNewOpening = !Objects.equals(opensAt, session.saleOpensAt());
    if (session.hasBuyers() && (isMoved || isNewOpening)) {
      throw new ProgrammeConflictException(
          "Suất này đã có người giữ ghế hoặc đặt vé, chỉ đổi được giá.");
    }
    if (isNewOpening) requireUsableOpening(opensAt, start);
    else requireOpensBefore(opensAt, start);
    if (isMoved) {
      toStart(request.startsAt());
      requireFree(venueId, List.of(start), session.durationMinutes(), new Long[] {id});
      rememberDropped(id);
    }
    if (isNewRoom) deleteSeats(id);
    // Đang bán mà hẹn lại giờ mở bán thì hàng chờ cũng bắt đầu lại.
    if (isNewOpening && opensAt != null && session.isOpen()) deleteQueue(id);
    if (opensAt == null && !session.isOpen()) dropAbsentees(id);
    jdbc.sql(
            """
            UPDATE event_sessions
            SET venue_id = :venueId, starts_at = :start, sale_opens_at = :opensAt,
                prices = :prices::jsonb, managed_on_web = true, revision = revision + 1
            WHERE id = :id
            """)
        .param("venueId", venueId)
        .param("start", start.atOffset(ZoneOffset.UTC))
        .param("opensAt", toParam(opensAt), Types.TIMESTAMP_WITH_TIMEZONE)
        .param("prices", toJson(request.prices()))
        .param("id", id)
        .update();
    events.savePrices(id, venueId, prices);
    return true;
  }

  /**
   * @return {@code false} nếu không có suất này
   * @throws ProgrammeConflictException nếu đã có người giữ ghế hoặc đặt vé
   */
  @Transactional
  boolean deleteSession(long id) {
    Optional<Editable> found = lockForChange(id);
    if (found.isEmpty()) return false;
    if (found.get().hasBuyers()) {
      throw new ProgrammeConflictException(
          "Suất này đã có người giữ ghế hoặc đặt vé nên không xoá được.");
    }
    rememberDropped(id);
    deleteQueue(id);
    deleteSeats(id);
    jdbc.sql("DELETE FROM event_sessions WHERE id = :id").param("id", id).update();
    return true;
  }

  /**
   * Ngừng bán vĩnh viễn, và trả mọi ghế đang giữ hay đã bán về trống. Từ đây tới hết giao dịch
   * không ai giữ, mua hay huỷ vé được, nên nơi gọi phải huỷ và hoàn tiền mọi vé của suất trong cùng
   * giao dịch.
   *
   * @return {@code false} nếu không có suất này
   * @throws ProgrammeConflictException nếu suất đã diễn hoặc đã huỷ
   */
  @Transactional(propagation = Propagation.MANDATORY)
  public boolean cancelSession(long id, String reason, long adminId) {
    if (lockForChange(id).isEmpty()) return false;
    rememberDropped(id);
    jdbc.sql(
            """
            UPDATE event_sessions
            SET status = 'CANCELLED', cancel_reason = :reason, cancelled_at = statement_timestamp(),
                cancelled_by = :adminId, managed_on_web = true, revision = revision + 1
            WHERE id = :id
            """)
        .param("reason", reason)
        .param("adminId", adminId)
        .param("id", id)
        .update();
    jdbc.sql(
            """
            UPDATE session_seats
            SET status = 'AVAILABLE', order_id = NULL, held_by = NULL, hold_expires_at = NULL
            WHERE session_id = :id AND status <> 'AVAILABLE'
            """)
        .param("id", id)
        .update();
    return true;
  }

  private record Editable(
      long venueId,
      Instant startsAt,
      Instant saleOpensAt,
      int durationMinutes,
      boolean isUpcoming,
      boolean isOpen,
      boolean hasBuyers) {}

  /** Khoá luôn việc giữ ghế, để không ai kịp giữ ghế giữa lúc kiểm tra và lúc sửa. */
  private Optional<Editable> lockForChange(long id) {
    jdbc.sql("LOCK TABLE session_seats IN EXCLUSIVE MODE").update();
    lockSchedule();
    Optional<Editable> session =
        jdbc.sql(
                """
                SELECT s.venue_id, s.starts_at, s.sale_opens_at, e.duration_minutes,
                       %s AS is_upcoming, %s AS is_open, %s AS has_buyers
                FROM event_sessions s JOIN events e ON e.id = s.event_id
                WHERE s.id = :id
                """
                    .formatted(EventRepository.UPCOMING, EventRepository.ON_SALE, HAS_BUYERS))
            .param("id", id)
            .query((rs, rowNum) ->
                new Editable(
                    rs.getLong("venue_id"),
                    EventRepository.instant(rs, "starts_at"),
                    EventRepository.nullableInstant(rs, "sale_opens_at"),
                    rs.getInt("duration_minutes"),
                    rs.getBoolean("is_upcoming"),
                    rs.getBoolean("is_open"),
                    rs.getBoolean("has_buyers")))
            .optional();
    if (session.isPresent() && !session.get().isUpcoming()) {
      throw new ProgrammeConflictException("Suất đã diễn hoặc đã huỷ thì không sửa được.");
    }
    return session;
  }

  private void lockSchedule() {
    jdbc.sql("LOCK TABLE event_sessions IN SHARE ROW EXCLUSIVE MODE").update();
  }

  private void deleteSeats(long sessionId) {
    jdbc.sql("DELETE FROM session_seats WHERE session_id = :id").param("id", sessionId).update();
  }

  /** Phải gọi trước khi đụng tới dòng của suất, cùng thứ tự khoá với lúc xếp hàng. */
  private void deleteQueue(long sessionId) {
    jdbc.sql("DELETE FROM queue_entries WHERE session_id = :id").param("id", sessionId).update();
  }

  /**
   * Bỏ hẹn giờ để bán ngay thì lúc này là lúc mở bán, ai đang vắng thì mất lá thăm. Suất không còn
   * giờ mở bán nên {@link QueueRepository#join} không tự nhận ra được. Cũng phải gọi trước khi đụng
   * tới dòng của suất.
   */
  private void dropAbsentees(long sessionId) {
    jdbc.sql(
            """
            DELETE FROM queue_entries
            WHERE session_id = :id
              AND seen_at < statement_timestamp() - :awayMs * interval '1 millisecond'
            """)
        .param("id", sessionId)
        .param("awayMs", away.toMillis())
        .update();
  }

  /** Để lần khởi động sau, lịch trong file không mở lại suất ở chỗ cũ. */
  private void rememberDropped(long sessionId) {
    jdbc.sql(
            """
            INSERT INTO dropped_showtimes (event_id, venue_id, starts_at)
            SELECT s.event_id, s.venue_id, s.starts_at
            FROM event_sessions s JOIN events e ON e.id = s.event_id
            WHERE s.id = :id AND e.code IS NOT NULL
            ON CONFLICT DO NOTHING
            """)
        .param("id", sessionId)
        .update();
  }

  private Instant toStart(LocalDateTime time) {
    Instant start = toInstant(time);
    requireFuture(start);
    if (start.isAfter(Instant.now().plus(FARTHEST))) {
      throw new IllegalArgumentException("Chỉ tạo được suất trong vòng một năm tới.");
    }
    return start;
  }

  /**
   * @param opensAt {@code null} là bán ngay
   */
  private static void requireUsableOpening(Instant opensAt, Instant start) {
    if (opensAt != null) requireFuture(opensAt);
    requireOpensBefore(opensAt, start);
  }

  private static void requireOpensBefore(Instant opensAt, Instant start) {
    if (opensAt != null && !opensAt.isBefore(start)) {
      throw new IllegalArgumentException("Giờ mở bán phải trước giờ diễn.");
    }
  }

  private static void requireFuture(Instant time) {
    if (!time.isAfter(Instant.now())) {
      throw new IllegalArgumentException(WHEN.format(time) + " đã qua rồi.");
    }
  }

  private static Instant toInstant(LocalDateTime time) {
    return time == null ? null : time.atZone(EventFile.VIETNAM).toInstant();
  }

  private static OffsetDateTime toParam(Instant time) {
    return time == null ? null : time.atOffset(ZoneOffset.UTC);
  }

  private long findVenue(String code) {
    return events
        .findVenueId(code)
        .orElseThrow(() -> new IllegalArgumentException("Không có phòng này."));
  }

  private List<RowPrice> resolve(long venueId, List<Price> own) {
    List<Price> prices = own == null ? events.findPlanPrices(venueId) : own;
    if (prices.isEmpty()) throw new IllegalArgumentException("Thiếu giá vé.");
    if (prices.stream().anyMatch(price -> price.price() > SeatingPlan.MAX_PRICE)) {
      throw new IllegalArgumentException("Giá vé cao nhất là 100.000.000 đồng.");
    }
    return RowPrices.resolve(events.findRows(venueId), prices);
  }

  private String toJson(List<Price> prices) {
    return prices == null ? null : json.writeValueAsString(prices);
  }

  /**
   * Phòng phải trống trong suốt các suất này.
   *
   * @param starts theo thứ tự thời gian
   * @param ownIds các suất đang được sửa, không tính là chiếm phòng
   */
  private void requireFree(long venueId, List<Instant> starts, int minutes, Long[] ownIds) {
    for (int i = 1; i < starts.size(); i++) {
      if (starts.get(i).isBefore(starts.get(i - 1).plus(Duration.ofMinutes(minutes)))) {
        throw new ProgrammeConflictException(
            "Hai suất lúc %s và %s chồng giờ nhau, vì mỗi suất dài %d phút."
                .formatted(WHEN.format(starts.get(i - 1)), WHEN.format(starts.get(i)), minutes));
      }
    }
    jdbc.sql(
            """
            SELECT start, v.name, e.title, s.starts_at,
                   s.starts_at + e.duration_minutes * interval '1 minute' AS ends_at
            FROM unnest(:starts::text[]::timestamptz[]) AS start
            JOIN event_sessions s ON s.venue_id = :venueId AND s.id <> ALL(:ownIds)
            JOIN events e ON e.id = s.event_id
            JOIN venues v ON v.id = s.venue_id
            WHERE %s
            ORDER BY start, s.starts_at
            LIMIT 1
            """
                .formatted(EventRepository.overlaps(":minutes")))
        .param("starts", EventRepository.texts(starts))
        .param("venueId", venueId)
        .param("ownIds", ownIds)
        .param("minutes", minutes)
        .query((rs, rowNum) ->
            "Suất lúc %s không xếp được: %s đã có %s từ %s tới %s."
                .formatted(
                    WHEN.format(EventRepository.instant(rs, "start")),
                    rs.getString("name"),
                    rs.getString("title"),
                    WHEN.format(EventRepository.instant(rs, "starts_at")),
                    WHEN.format(EventRepository.instant(rs, "ends_at"))))
        .optional()
        .ifPresent(problem -> {
          throw new ProgrammeConflictException(problem);
        });
  }
}
