package com.seatscape.event;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.jayway.jsonpath.JsonPath;
import com.seatscape.CsrfPair;
import com.seatscape.TestDatabase;
import com.seatscape.venue.VenueSeeder;
import java.io.UnsupportedEncodingException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MockMvcTester.MockMvcRequestBuilder;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

/** Quản trị tạo và sửa sự kiện, suất diễn. Các suất thử ở tháng sau, dữ liệu mẫu chưa tới đó. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class ProgrammeApiIntegrationTest {

  private static final LocalDate DAY = LocalDate.now(EventFile.VIETNAM).plusDays(40);
  private static final String CINEMA_PRICES =
      """
      [{"section": "MAIN", "price": 50000}, {"section": "MAIN", "rows": ["E", "F"], "price": 90000}]
      """;

  @Autowired MockMvcTester mvc;
  @Autowired EventRepository events;
  @Autowired HoldRepository holds;
  @Autowired ProgrammeRepository programme;
  @Autowired EventSeeder seeder;
  @Autowired VenueSeeder venueSeeder;
  @Autowired JdbcClient jdbc;

  private int eventId;

  @BeforeEach
  void createEvent() {
    eventId = read(post("/api/admin/events", info("Phim mới", 90)), "$.id");
  }

  @Test
  void onlyAdminsMayUseIt() {
    for (String role : List.of("USER", "STAFF")) {
      var someone = user("ai-do").roles(role);
      assertThat(mvc.get().uri("/api/admin/events").with(someone)).hasStatus(403);
      assertThat(mvc.get().uri("/api/admin/rooms").with(someone)).hasStatus(403);
      assertThat(body(mvc.post().uri("/api/admin/events"), info("Lén", 90)).with(someone))
          .hasStatus(403);
      assertThat(
              body(mvc.put().uri("/api/admin/sessions/1"), session("cinema-01", "10:00", "null"))
                  .with(someone))
          .hasStatus(403);
      assertThat(mvc.delete().uri("/api/admin/sessions/1").with(CsrfPair.csrf()).with(someone))
          .hasStatus(403);
    }
    assertThat(mvc.get().uri("/api/admin/events")).hasStatus(401);
  }

  @Test
  void aNewEventIsPublicOnceItHasASession() {
    assertThat(isListed()).isFalse();

    MvcTestResult added = add("cinema-01", CINEMA_PRICES, "10:00", "19:30");

    assertThat(added).hasStatusOk();
    assertThat(isListed()).isTrue();
    var event = events.findById(eventId).orElseThrow();
    assertThat(event.title()).isEqualTo("Phim mới");
    assertThat(event.sessions()).hasSize(2);
    var first = event.sessions().getFirst();
    assertThat(first.startsAt()).isEqualTo(at("10:00"));
    assertThat(first.minPrice()).isEqualTo(50_000);
    assertThat(first.maxPrice()).isEqualTo(90_000);
    assertThat(first.availableSeats()).isEqualTo(150);
    assertThat(prices(first.id()))
        .containsEntry("MAIN A", 50_000L)
        .containsEntry("MAIN E", 90_000L)
        .containsEntry("MAIN F", 90_000L)
        .containsEntry("MAIN G", 50_000L);
    // Mở ra sửa thì thấy đúng bảng giá đã nhập, không phải mười dòng cho mười hàng.
    assertThat(added).bodyJson().extractingPath("$.sessions[0].prices").asArray().hasSize(2);
    assertThat(added)
        .bodyJson()
        .extractingPath("$.sessions[0].prices[1].rows")
        .asArray()
        .containsExactly("E", "F");
  }

  @Test
  void aBuyerCanHoldSeatsOfANewSession() {
    long session = addOne("concert-01", concertPrices(), "20:00");
    long seat = seat(session, "Sàn", "A");

    var hold = holds.hold(session, createUser(), Set.of(seat)).orElseThrow().myHold();

    assertThat(hold.total()).isEqualTo(300_000);
  }

  @ParameterizedTest
  @CsvSource(
      delimiter = '|',
      textBlock =
          """
          "title": "Phim mới"          | "title": " "
          "title": "Phim mới"          | "name": "Phim mới"
          "type": "MOVIE"              | "type": "OPERA"
          "description": "Mô tả"       | "description": ""
          "durationMinutes": 90        | "durationMinutes": 0
          "durationMinutes": 90        | "durationMinutes": 601
          """)
  void rejectsBadEvents(String good, String bad) {
    String event = info("Phim mới", 90);
    assertThat(event).contains(good);
    assertThat(post("/api/admin/events", event.replace(good, bad))).hasStatus(400);
    assertThat(put("/api/admin/events/" + eventId, event.replace(good, bad))).hasStatus(400);
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "null",
        "[]",
        "[{\"section\": \"VIP\", \"price\": 50000}]",
        "[{\"section\": \"MAIN\", \"rows\": [\"A\"], \"price\": 50000}]",
        "[{\"section\": \"MAIN\", \"price\": 5000}, {\"section\": \"MAIN\", \"rows\": [\"Z\"], \"price\": 1}]",
        "[{\"section\": \"MAIN\", \"price\": -1}]",
        "[{\"section\": \"MAIN\", \"price\": 100000001}]",
        "[{\"section\": \"MAIN\", \"price\": 50000.5}]",
        "[null]"
      })
  void rejectsPriceListsThatDoNotFitTheRoom(String prices) {
    assertThat(add("cinema-01", prices, "10:00")).hasStatus(400);
    assertThat(events.findById(eventId).orElseThrow().sessions()).isEmpty();
  }

  @Test
  void rejectsBadTimesAndRooms() {
    assertThat(add("cinema-99", CINEMA_PRICES, "10:00")).hasStatus(400);
    assertThat(add("cinema-01", CINEMA_PRICES)).hasStatus(400);
    for (LocalDate day : List.of(DAY.minusDays(50), DAY.plusYears(1))) {
      assertThat(addRaw("cinema-01", CINEMA_PRICES, "\"%sT10:00\"".formatted(day))).hasStatus(400);
    }
    assertThat(post("/api/admin/events/0/sessions", sessions("cinema-01", CINEMA_PRICES, "10:00")))
        .hasStatus(404);
  }

  @Test
  void aRoomHoldsOneShowAtATime() {
    assertThat(add("cinema-01", CINEMA_PRICES, "10:00")).hasStatusOk();

    // Phim dài 90 phút.
    for (String time : List.of("10:00", "11:29", "08:31")) {
      MvcTestResult rejected = add("cinema-01", CINEMA_PRICES, "15:00", time);
      assertThat(rejected).hasStatus(409);
      assertThat(rejected)
          .bodyJson()
          .extractingPath("$.detail")
          .asString()
          .contains(time, "Phim mới", "10:00", "11:30");
    }
    // Một suất hỏng thì suất 15:00 cũng không được thêm.
    assertThat(events.findById(eventId).orElseThrow().sessions()).hasSize(1);
    assertThat(add("cinema-01", CINEMA_PRICES, "15:00", "16:29")).hasStatus(409);
    assertThat(add("cinema-01", CINEMA_PRICES, "15:00", "15:00")).hasStatus(409);

    assertThat(add("cinema-01", CINEMA_PRICES, "11:30", "08:30")).hasStatusOk();
    assertThat(add("concert-01", concertPrices(), "10:00")).hasStatusOk();
  }

  @Test
  void aLongerEventMustStillFitItsRoom() {
    assertThat(add("cinema-01", CINEMA_PRICES, "10:00", "12:00")).hasStatusOk();
    String event = "/api/admin/events/" + eventId;

    assertThat(put(event, info("Dài hơn", 121))).hasStatus(409);
    assertThat(events.findById(eventId).orElseThrow().title()).isEqualTo("Phim mới");

    MvcTestResult changed = put(event, info(" Dài hơn ", 120));
    assertThat(changed).hasStatusOk().bodyJson().extractingPath("$.title").isEqualTo("Dài hơn");
    assertThat(put("/api/admin/events/0", info("Không có", 90))).hasStatus(404);
  }

  @Test
  void newPricesOnlyApplyToFreeSeats() {
    long session = addOne("cinema-01", CINEMA_PRICES, "10:00");
    long held = seat(session, "MAIN", "A");
    long buyer = createUser();
    holds.hold(session, buyer, Set.of(held));
    int revision = holds.findAvailability(session, null).orElseThrow().sessionRevision();

    assertThat(change(session, "cinema-01", "10:00", "[{\"section\": \"MAIN\", \"price\": 70000}]"))
        .hasStatus(204);

    var seen = holds.findAvailability(session, buyer).orElseThrow();
    assertThat(seen.myHold().total()).isEqualTo(50_000);
    assertThat(seen.sessionRevision()).isEqualTo(revision + 1);
    assertThat(events.findSession(session).orElseThrow().revision()).isEqualTo(revision + 1);
    assertThat(prices(session)).containsEntry("MAIN E", 70_000L).containsEntry("MAIN B", 70_000L);
  }

  @Test
  void aSessionCanMoveUntilSomeoneHoldsASeat() {
    long session = addOne("cinema-01", CINEMA_PRICES, "10:00");

    assertThat(change(session, "concert-01", "19:30", concertPrices())).hasStatus(204);

    var moved = events.findSession(session).orElseThrow();
    assertThat(moved.startsAt()).isEqualTo(at("19:30"));
    assertThat(events.findVenueCode(session)).contains("concert-01");
    assertThat(prices(session).keySet()).noneMatch(row -> row.startsWith("MAIN"));
    assertThat(events.findPrices(session)).hasSize(seatCount("concert-01"));

    holds.hold(session, createUser(), Set.of(seat(session, "Sàn", "A")));
    assertThat(change(session, "concert-01", "19:45", concertPrices())).hasStatus(409);
    assertThat(change(session, "cinema-01", "19:30", CINEMA_PRICES)).hasStatus(409);
    assertThat(delete(session)).hasStatus(409);
    assertThat(events.findSession(session).orElseThrow().startsAt()).isEqualTo(at("19:30"));
  }

  @Test
  void movingASessionMayOverlapOnlyItself() {
    long session = addOne("cinema-01", CINEMA_PRICES, "10:00");
    assertThat(add("cinema-01", CINEMA_PRICES, "14:00")).hasStatusOk();

    assertThat(change(session, "cinema-01", "10:30", CINEMA_PRICES)).hasStatus(204);
    assertThat(change(session, "cinema-01", "13:00", CINEMA_PRICES)).hasStatus(409);
  }

  @Test
  void onlyAnUntouchedUpcomingSessionCanBeDeleted() {
    long session = addOne("cinema-01", CINEMA_PRICES, "10:00");
    jdbc.sql("INSERT INTO queue_entries (session_id, user_id) VALUES (:session, :user)")
        .param("session", session)
        .param("user", createUser())
        .update();

    assertThat(delete(session)).hasStatus(204);
    assertThat(events.findSession(session)).isEmpty();
    assertThat(delete(session)).hasStatus(404);

    long started = addOne("cinema-01", CINEMA_PRICES, "10:00");
    jdbc.sql("UPDATE event_sessions SET starts_at = now() - interval '1 minute' WHERE id = :id")
        .param("id", started)
        .update();
    assertThat(delete(started)).hasStatus(409);
    assertThat(change(started, "cinema-01", "11:00", CINEMA_PRICES)).hasStatus(409);
  }

  @Test
  void aCancelledSessionFreesItsRoomAndStaysVisibleToWhoeverHasTheLink() {
    long session = addOne("cinema-01", CINEMA_PRICES, "10:00");
    long buyer = createUser();
    holds.hold(session, buyer, Set.of(seat(session, "MAIN", "A")));

    assertThat(programme.cancelSession(session, "Máy chiếu hỏng", buyer)).isTrue();

    var cancelled = events.findSession(session).orElseThrow();
    assertThat(cancelled.cancelReason()).isEqualTo("Máy chiếu hỏng");
    assertThat(cancelled.onSale()).isFalse();
    assertThat(isListed()).isFalse();
    assertThat(delete(session)).hasStatus(409);
    assertThat(change(session, "cinema-01", "11:00", CINEMA_PRICES)).hasStatus(409);
    assertThat(add("cinema-01", CINEMA_PRICES, "10:00")).hasStatusOk();
    assertThat(add("cinema-01", CINEMA_PRICES, "10:00")).hasStatus(409);
  }

  @Test
  void anEditableYardGivesItsOwnPricesUnlessTheSessionHasSome() {
    long follows = addOne("outdoor-01", "null", "17:00");
    String own =
        """
        [{"section": "VIP", "price": 10}, {"section": "Khu A", "price": 20},
         {"section": "Khu B", "price": 20}, {"section": "Khu C", "price": 20},
         {"section": "Khán đài", "price": 5}]
        """;
    long special = addOne("outdoor-01", own, "21:00");
    assertThat(prices(follows)).containsEntry("VIP A", 1_500_000L);
    assertThat(prices(special)).containsEntry("VIP A", 10L);

    // Ban tổ chức tăng giá mọi khu trong sơ đồ sân.
    jdbc.sql(
            """
            UPDATE venues SET section_prices = (
              SELECT jsonb_object_agg(key, 7) FROM jsonb_each(section_prices))
            WHERE code = 'outdoor-01'
            """)
        .update();
    events.followPlan("outdoor-01");

    assertThat(prices(follows)).containsEntry("VIP A", 7L);
    assertThat(prices(special)).containsEntry("VIP A", 10L);
    var event = get("/api/admin/events/" + eventId);
    assertThat(event)
        .bodyJson()
        .extractingPath("$.sessions[*].followsPlan")
        .asArray()
        .containsExactly(true, false);
  }

  @Test
  void listsRoomsWithTheirRows() {
    MvcTestResult rooms = get("/api/admin/rooms");
    assertThat(rooms)
        .bodyJson()
        .extractingPath("$[*].code")
        .asArray()
        .containsExactlyInAnyOrder("cinema-01", "concert-01", "outdoor-01");
    assertThat(rooms)
        .bodyJson()
        .extractingPath("$[?(@.code == 'cinema-01')].sections[0].rows[*]")
        .asArray()
        .containsExactly("A", "B", "C", "D", "E", "F", "G", "H", "I", "J");
    assertThat(rooms)
        .bodyJson()
        .extractingPath("$[?(@.code == 'concert-01')].sections[*].code")
        .asArray()
        .containsExactly("Sàn", "Tầng 1", "Tầng 2");
  }

  // Các test dưới đây: file lịch được nạp lại mỗi lần khởi động, không được đè lên cái đã sửa tay.

  @Test
  void restartingKeepsWhatWasEditedOnTheWeb() throws Exception {
    load();
    int sample = sampleId();
    List<Long> before = sampleSessions();
    long repriced = before.get(0);
    long moved = before.get(1);
    long deleted = before.get(2);
    LocalDate start = DAY;

    assertThat(put("/api/admin/events/" + sample, info("Tên mới", 30))).hasStatusOk();
    assertThat(changeAt(repriced, start + "T03:15", "[{\"section\": \"MAIN\", \"price\": 1000}]"))
        .hasStatus(204);
    assertThat(changeAt(moved, start.plusDays(1) + "T05:00", CINEMA_PRICES)).hasStatus(204);
    assertThat(delete(deleted)).hasStatus(204);
    load();

    assertThat(events.findById(sample).orElseThrow().title()).isEqualTo("Tên mới");
    assertThat(sampleSessions()).containsExactly(repriced, moved, before.get(3));
    assertThat(prices(repriced)).containsEntry("MAIN A", 1000L);
    assertThat(prices(moved)).containsEntry("MAIN E", 90_000L);
    assertThat(prices(before.get(3))).containsEntry("MAIN A", 20_000L);
  }

  @Test
  void restartingDoesNotReopenACancelledSession() throws Exception {
    load();
    List<Long> before = sampleSessions();
    long admin = createUser();
    programme.cancelSession(before.getFirst(), "Mưa bão", admin);

    load();

    assertThat(sampleSessions()).isEqualTo(before);
    var cancelled = events.findSession(before.getFirst()).orElseThrow();
    assertThat(cancelled.cancelReason()).isEqualTo("Mưa bão");
    assertThat(events.findById(sampleId()).orElseThrow().sessions()).hasSize(before.size() - 1);
  }

  @Test
  void theScheduleInAFileGivesWayToSessionsMadeOnTheWeb() throws Exception {
    // Suất 3:00 dài 90 phút, đè lên suất 3:15 mà file sắp mở.
    long mine = addOne("cinema-01", CINEMA_PRICES, "03:00");

    load();

    assertThat(sampleSessions()).hasSize(3);
    assertThat(events.findSession(mine)).isPresent();
    load();
    assertThat(sampleSessions()).hasSize(3);
  }

  @Test
  void aBiggerRoomAddsSeatsToSessionsMadeOnTheWeb() throws Exception {
    long session = addOne("cinema-01", CINEMA_PRICES, "10:00");
    String cinema =
        new ClassPathResource("venues/cinema-01.json").getContentAsString(StandardCharsets.UTF_8);

    venueSeeder.load(file("cinema-01", cinema.replace("\"rows\": 10", "\"rows\": 11")));
    load();

    assertThat(prices(session)).hasSize(11).containsEntry("MAIN K", 50_000L);
  }

  /** Bốn ngày liền, mỗi ngày một suất 3:15, bắt đầu từ {@link #DAY}. */
  private void load() throws Exception {
    String event =
        """
        {"title": "Mẫu", "type": "MOVIE", "description": "Mô tả", "durationMinutes": 30,
         "schedules": [{"venue": "cinema-01", "times": ["03:15"], "daysAhead": 3,
           "prices": [{"section": "MAIN", "price": 20000}]}]}
        """;
    seeder.load(DAY.atStartOfDay(EventFile.VIETNAM).toInstant(), file("mau", event));
  }

  private int sampleId() {
    return jdbc.sql("SELECT id FROM events WHERE code = 'mau'").query(Integer.class).single();
  }

  private List<Long> sampleSessions() {
    return jdbc.sql("SELECT id FROM event_sessions WHERE event_id = :id ORDER BY starts_at")
        .param("id", sampleId())
        .query(Long.class)
        .list();
  }

  private static Resource file(String code, String content) {
    return new ByteArrayResource(content.getBytes(StandardCharsets.UTF_8)) {
      @Override
      public String getFilename() {
        return code + ".json";
      }
    };
  }

  private boolean isListed() {
    return events.findUpcoming().stream().anyMatch(event -> event.id() == eventId);
  }

  private static Instant at(String time) {
    return DAY.atTime(LocalTime.parse(time)).atZone(EventFile.VIETNAM).toInstant();
  }

  private static String info(String title, int minutes) {
    return """
    {"title": "%s", "type": "MOVIE", "description": "Mô tả", "durationMinutes": %d}
    """
        .formatted(title, minutes);
  }

  private static String concertPrices() {
    return """
    [{"section": "Sàn", "price": 300000}, {"section": "Tầng 1", "price": 200000},
     {"section": "Tầng 2", "price": 100000}]
    """;
  }

  private static String sessions(String venue, String prices, String... times) {
    String starts =
        List.of(times).stream()
            .map(time -> "\"%sT%s\"".formatted(DAY, time))
            .collect(Collectors.joining(", "));
    return raw(venue, prices, starts);
  }

  private static String raw(String venue, String prices, String starts) {
    return """
    {"venueCode": "%s", "startsAt": [%s], "prices": %s}
    """
        .formatted(venue, starts, prices);
  }

  private static String session(String venue, String time, String prices) {
    return """
    {"venueCode": "%s", "startsAt": "%sT%s", "prices": %s}
    """
        .formatted(venue, DAY, time, prices);
  }

  private MvcTestResult add(String venue, String prices, String... times) {
    return post("/api/admin/events/%d/sessions".formatted(eventId), sessions(venue, prices, times));
  }

  private MvcTestResult addRaw(String venue, String prices, String starts) {
    return post("/api/admin/events/%d/sessions".formatted(eventId), raw(venue, prices, starts));
  }

  private long addOne(String venue, String prices, String time) {
    assertThat(add(venue, prices, time)).hasStatusOk();
    return events.findById(eventId).orElseThrow().sessions().stream()
        .filter(session -> session.startsAt().equals(at(time)))
        .findFirst()
        .orElseThrow()
        .id();
  }

  private MvcTestResult change(long id, String venue, String time, String prices) {
    return put("/api/admin/sessions/" + id, session(venue, time, prices));
  }

  private MvcTestResult changeAt(long id, String startsAt, String prices) {
    return put(
        "/api/admin/sessions/" + id,
        """
        {"venueCode": "cinema-01", "startsAt": "%s", "prices": %s}
        """
            .formatted(startsAt, prices));
  }

  private MvcTestResult delete(long id) {
    return admin(mvc.delete().uri("/api/admin/sessions/" + id).with(CsrfPair.csrf()));
  }

  private MvcTestResult get(String path) {
    return admin(mvc.get().uri(path));
  }

  private MvcTestResult post(String path, String json) {
    return admin(body(mvc.post().uri(path), json));
  }

  private MvcTestResult put(String path, String json) {
    return admin(body(mvc.put().uri(path), json));
  }

  private static MockMvcRequestBuilder body(MockMvcRequestBuilder request, String json) {
    return request.contentType(MediaType.APPLICATION_JSON).content(json).with(CsrfPair.csrf());
  }

  private static MvcTestResult admin(MockMvcRequestBuilder request) {
    return request.with(user("quan-tri").roles("ADMIN")).exchange();
  }

  private static <T> T read(MvcTestResult response, String path) {
    try {
      return JsonPath.read(response.getResponse().getContentAsString(StandardCharsets.UTF_8), path);
    } catch (UnsupportedEncodingException e) {
      throw new IllegalStateException(e);
    }
  }

  /** Giá của từng hàng, ví dụ "MAIN A". Hàng nào có hai giá thì lỗi. */
  private Map<String, Long> prices(long session) {
    return jdbc
        .sql(
            """
            SELECT DISTINCT section || ' ' || row_label AS name, list_price
            FROM session_seats JOIN seats ON seats.id = seat_id
            WHERE session_id = :id
            """)
        .param("id", session)
        .query((rs, rowNum) -> Map.entry(rs.getString("name"), rs.getLong("list_price")))
        .list()
        .stream()
        .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
  }

  private int seatCount(String venue) {
    return jdbc.sql(
            "SELECT count(*) FROM seats JOIN venues v ON v.id = venue_id WHERE v.code = :code AND is_active")
        .param("code", venue)
        .query(Integer.class)
        .single();
  }

  private long seat(long session, String section, String row) {
    return jdbc.sql(
            """
            SELECT min(seat_id) FROM session_seats JOIN seats ON seats.id = seat_id
            WHERE session_id = :id AND section = :section AND row_label = :row
            """)
        .param("id", session)
        .param("section", section)
        .param("row", row)
        .query(Long.class)
        .single();
  }

  private long createUser() {
    return jdbc.sql(
            "INSERT INTO users (email, password_hash) VALUES ('a@example.com', 'x') RETURNING id")
        .query(Long.class)
        .single();
  }
}
