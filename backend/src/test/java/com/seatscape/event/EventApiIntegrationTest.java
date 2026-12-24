package com.seatscape.event;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.seatscape.TestDatabase;
import com.seatscape.event.EventRepository.SeatPrice;
import com.seatscape.event.EventRepository.Showing;
import com.seatscape.venue.VenueSeeder;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.zip.GZIPInputStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class EventApiIntegrationTest {

  /** Giờ không trùng với suất nào của dữ liệu mẫu. */
  private static final String EVENT =
      """
      {"title": "Phim thử", "type": "MOVIE", "description": "Mô tả", "durationMinutes": 30,
       "schedules": [{"venue": "cinema-01", "times": ["03:15"], "daysAhead": 1,
         "prices": [{"section": "MAIN", "price": 50000},
                    {"section": "MAIN", "rows": ["J"], "price": 70000}]}]}
      """;

  @Autowired MockMvcTester mvc;
  @Autowired EventSeeder seeder;
  @Autowired VenueSeeder venueSeeder;
  @Autowired EventRepository events;
  @Autowired HoldRepository holds;
  @Autowired JdbcClient jdbc;

  /** Đầu ngày mai ở Việt Nam: còn đủ hai suất 3:15, và chưa suất nào bắt đầu khi test chạy. */
  private Instant tomorrow;

  private long eventId;
  private List<Long> sessionIds;

  @BeforeEach
  void loadTestEvent() throws Exception {
    tomorrow =
        LocalDate.now(EventFile.VIETNAM).plusDays(1).atStartOfDay(EventFile.VIETNAM).toInstant();
    seeder.load(tomorrow, file(EVENT));
    eventId = jdbc.sql("SELECT id FROM events WHERE code = 'test'").query(Long.class).single();
    sessionIds = sessionIds();
  }

  @Test
  void sampleDataHasAFilmAndAConcert() {
    assertThat(events.findUpcoming())
        .extracting(EventRepository.EventSummary::type)
        .contains(EventType.MOVIE, EventType.CONCERT);
  }

  @Test
  void listsEventsWithTheDayAndLowestPriceOfEachSession() {
    long second = sessionIds.get(1);
    jdbc.sql(
            "UPDATE session_seats SET list_price = 40000 WHERE session_id = :id AND seat_id = :seat")
        .param("id", second)
        .param("seat", seatIds(second).getLast())
        .update();

    var event =
        events.findUpcoming().stream().filter(e -> e.id() == eventId).findFirst().orElseThrow();
    Instant first = tomorrow.plus(Duration.ofMinutes(3 * 60 + 15));
    assertThat(event.title()).isEqualTo("Phim thử");
    assertThat(event.sessions())
        .containsExactly(
            new Showing(first, 50_000, null),
            new Showing(first.plus(Duration.ofDays(1)), 40_000, null));

    var body = assertThat(mvc.get().uri("/api/events")).hasStatusOk().bodyJson();
    body.extractingPath("$[?(@.id == %d)].sessions[0].startsAt".formatted(eventId))
        .asArray()
        .containsExactly(first.toString());
  }

  @Test
  void theEventWithTheNextSessionComesFirst() {
    assertThat(events.findUpcoming())
        .extracting(event -> event.sessions().getFirst().startsAt())
        .isSorted();
  }

  @Test
  void returnsAnEventWithItsSessions() {
    var response = mvc.get().uri("/api/events/" + eventId).exchange();

    assertThat(response).hasStatusOk();
    var body = assertThat(response).bodyJson();
    body.extractingPath("$.title").isEqualTo("Phim thử");
    body.extractingPath("$.sessions.length()").isEqualTo(2);
    body.extractingPath("$.sessions[0].availableSeats").isEqualTo(150);
    body.extractingPath("$.sessions[0].minPrice").isEqualTo(50_000);
    body.extractingPath("$.sessions[0].maxPrice").isEqualTo(70_000);
    body.extractingPath("$.sessions[0].startsAt").asString().endsWith("20:15:00Z");
  }

  @Test
  void returnsASessionWithTheSameLayoutAsItsVenue() throws Exception {
    long id = sessionIds.getFirst();
    var session = assertThat(mvc.get().uri("/api/sessions/" + id)).hasStatusOk().bodyJson();
    session.extractingPath("$.title").isEqualTo("Phim thử");
    session.extractingPath("$.onSale").isEqualTo(true);

    String layout = body("/api/sessions/%d/layout".formatted(id));
    assertThat(layout).isEqualTo(body("/api/venues/cinema-01/layout"));

    var prices = assertThat(mvc.get().uri("/api/sessions/%d/prices".formatted(id)));
    prices.bodyJson().extractingPath("$.length()").isEqualTo(150);
    prices.bodyJson().extractingPath("$[0].price").isEqualTo(50_000);
  }

  @Test
  void missingThingsAreNotFound() {
    for (String path :
        List.of(
            "/api/events/0",
            "/api/sessions/0",
            "/api/sessions/0/layout",
            "/api/sessions/0/prices",
            "/api/sessions/0/availability")) {
      assertThat(mvc.get().uri(path)).hasStatus(404);
    }
    assertThat(mvc.get().uri("/api/events/abc")).hasStatus(400);
  }

  @Test
  void aStartedOrCancelledSessionIsNoLongerOnSale() {
    jdbc.sql("UPDATE event_sessions SET status = 'CANCELLED' WHERE id = :id")
        .param("id", sessionIds.get(0))
        .update();
    jdbc.sql("UPDATE event_sessions SET starts_at = now() - interval '1 minute' WHERE id = :id")
        .param("id", sessionIds.get(1))
        .update();

    assertThat(events.findById(eventId).orElseThrow().sessions()).isEmpty();
    assertThat(events.findUpcoming()).noneMatch(event -> event.id() == eventId);
    for (long id : sessionIds) {
      assertThat(events.findSession(id).orElseThrow().onSale()).isFalse();
    }
  }

  @Test
  void anExpiredHoldCountsAsAvailable() {
    long session = sessionIds.getFirst();
    List<Long> seats = seatIds(session);
    long user = createUser();
    hold(session, seats.get(0), user, Instant.now().plus(10, ChronoUnit.MINUTES));
    hold(session, seats.get(1), user, Instant.now().minus(1, ChronoUnit.MINUTES));
    sell(session, seats.get(2), user);

    var availability = holds.findAvailability(session, null).orElseThrow();
    assertThat(availability.held()).containsExactly(seats.get(0));
    assertThat(availability.sold()).containsExactly(seats.get(2));
    assertThat(events.findById(eventId).orElseThrow().sessions().getFirst().availableSeats())
        .isEqualTo(148);

    var admin =
        events.findForAdmin().stream().filter(s -> s.id() == session).findFirst().orElseThrow();
    assertThat(admin.availableSeats()).isEqualTo(148);
    assertThat(admin.heldSeats()).isEqualTo(1);
    assertThat(admin.soldSeats()).isEqualTo(1);
    assertThat(admin.revenue()).isEqualTo(50_000);
  }

  @Test
  void loadingAgainKeepsSessionsAndOnlyChangesPricesOfFreeSeats() throws Exception {
    long session = sessionIds.getFirst();
    List<Long> seats = seatIds(session);
    long user = createUser();
    sell(session, seats.get(0), user);
    hold(session, seats.get(1), user, Instant.now().plus(10, ChronoUnit.MINUTES));
    hold(session, seats.get(2), user, Instant.now().minus(1, ChronoUnit.MINUTES));

    seeder.load(tomorrow, file(EVENT.replace("50000", "55000")));

    assertThat(sessionIds()).isEqualTo(sessionIds);
    assertThat(events.findPrices(session))
        .extracting(SeatPrice::price)
        .startsWith(50_000L, 50_000L, 55_000L, 55_000L)
        .endsWith(70_000L);
  }

  @Test
  void sendsTheCompressedPricesOnlyToThoseWhoAskForThem() throws Exception {
    long session = sessionIds.getFirst();
    byte[] plain = prices(session, "br").getContentAsByteArray();

    MockHttpServletResponse compressed = prices(session, "gzip, br");

    assertThat(compressed.getHeader("Content-Encoding")).isEqualTo("gzip");
    assertThat(compressed.getContentAsByteArray().length).isLessThan(plain.length / 5);
    assertThat(
            new GZIPInputStream(new ByteArrayInputStream(compressed.getContentAsByteArray()))
                .readAllBytes())
        .isEqualTo(plain);
  }

  /** Giá đổi bằng cách nào cũng phải thấy, kể cả khi không ai báo cho chỗ nhớ sẵn. */
  @Test
  void aBrowserDownloadsThePricesAgainOnlyAfterTheyChanged() throws Exception {
    long session = sessionIds.getFirst();
    List<Long> seats = seatIds(session);
    long user = createUser();
    String mark = prices(session, "gzip").getHeader("ETag");
    assertThat(pricesUnless(session, mark)).hasStatus(304).body().isEmpty();

    // Có người giữ, mua hay lưu lại y như cũ thì giá không đổi.
    hold(session, seats.get(0), user, Instant.now().plus(10, ChronoUnit.MINUTES));
    sell(session, seats.get(1), user);
    seeder.load(tomorrow, file(EVENT));
    assertThat(pricesUnless(session, mark)).hasStatus(304);

    seeder.load(tomorrow, file(EVENT.replace("50000", "55000")));
    var changed = assertThat(pricesUnless(session, mark)).hasStatusOk().bodyJson();
    // Ghế đang giữ và đã bán vẫn theo giá đã chốt.
    changed.extractingPath("$[0].price").isEqualTo(50_000);
    changed.extractingPath("$[1].price").isEqualTo(50_000);
    changed.extractingPath("$[2].price").isEqualTo(55_000);

    // Hết giờ giữ thì ghế về giá mới, dù không có gì được ghi xuống database.
    String whileHeld = prices(session, "gzip").getHeader("ETag");
    hold(session, seats.get(0), user, Instant.now().minus(1, ChronoUnit.MINUTES));
    assertThat(pricesUnless(session, whileHeld))
        .hasStatusOk()
        .bodyJson()
        .extractingPath("$[0].price")
        .isEqualTo(55_000);
  }

  /** Tổng tiền và số ghế vẫn y nguyên, chỉ là hai ghế đổi giá cho nhau. */
  @Test
  void noticesTwoSeatsThatSwappedPrices() {
    long session = sessionIds.getFirst();
    List<Long> seats = seatIds(session);
    String mark = prices(session, "gzip").getHeader("ETag");

    jdbc.sql(
            """
            UPDATE session_seats
            SET list_price = CASE WHEN seat_id = :first THEN 70000 ELSE 50000 END
            WHERE session_id = :session AND seat_id IN (:first, :last)
            """)
        .param("session", session)
        .param("first", seats.getFirst())
        .param("last", seats.getLast())
        .update();

    var changed = assertThat(pricesUnless(session, mark)).hasStatusOk().bodyJson();
    changed.extractingPath("$[0].price").isEqualTo(70_000);
    changed.extractingPath("$[149].price").isEqualTo(50_000);
  }

  @Test
  void rejectsBrokenFiles() {
    for (Map.Entry<String, String> bad :
        Map.of(
                "cinema-01", "cinema-99",
                "\"J\"", "\"Z\"",
                "\"times\"", "\"time\"",
                "\"daysAhead\": 1", "\"daysAhead\": 0")
            .entrySet()) {
      assertThat(EVENT).contains(bad.getKey());
      assertThatThrownBy(
              () -> seeder.load(tomorrow, file(EVENT.replace(bad.getKey(), bad.getValue()))))
          .hasMessageContaining("test.json");
    }
  }

  @Test
  void twoEventsCannotStartInTheSameRoomAtTheSameTime() {
    assertThatThrownBy(() -> seeder.load(tomorrow, file("other", EVENT)))
        .hasMessageContaining("other.json")
        .hasMessageContaining("đã có sự kiện khác");
  }

  @Test
  void movingAShowReplacesItUnlessSomeoneHasASeat() throws Exception {
    long sold = sessionIds.get(1);
    sell(sold, seatIds(sold).getFirst(), createUser());

    seeder.load(tomorrow, file(EVENT.replace("03:15", "05:00")));

    assertThat(sessionIds()).hasSize(3).contains(sold).doesNotContain(sessionIds.get(0));
  }

  @Test
  void showsInTheSameRoomCannotOverlap() {
    // Phim dài 30 phút, bắt đầu lúc 3:15. Suất 3:45 là vừa sát.
    String next = EVENT.replace("03:15", "03:45");
    assertThatCode(() -> seeder.load(tomorrow, file("other", next))).doesNotThrowAnyException();
    assertThatThrownBy(() -> seeder.load(tomorrow, file("other", next.replace("03:45", "03:44"))))
        .hasMessageContaining("03:15")
        .hasMessageContaining("03:44")
        .hasMessageContaining("chồng giờ");
  }

  @Test
  void removingRowsDropsFreeSeatsButNeverSoldOnes() throws Exception {
    long session = sessionIds.getFirst();
    venueSeeder.load(cinemaWithNineRows());
    assertThat(events.findPrices(session)).hasSize(135);

    long lastSeat = seatIds(session).getLast();
    sell(session, lastSeat, createUser());
    String eightRows = cinema().replace("\"rows\": 10", "\"rows\": 8");
    assertThatThrownBy(() -> venueSeeder.load(resource("cinema-01", eightRows)))
        .hasMessageContaining("cinema-01.json")
        .hasMessageContaining("đã bán");
  }

  private static Resource cinemaWithNineRows() throws Exception {
    return resource("cinema-01", cinema().replace("\"rows\": 10", "\"rows\": 9"));
  }

  private static String cinema() throws Exception {
    return new ClassPathResource("venues/cinema-01.json")
        .getContentAsString(StandardCharsets.UTF_8);
  }

  private static Resource file(String content) {
    return file("test", content);
  }

  private static Resource file(String code, String content) {
    return resource(code, content);
  }

  private static Resource resource(String code, String content) {
    return new ByteArrayResource(content.getBytes(StandardCharsets.UTF_8)) {
      @Override
      public String getFilename() {
        return code + ".json";
      }
    };
  }

  private String body(String path) throws Exception {
    return mvc.get().uri(path).exchange().getResponse().getContentAsString(StandardCharsets.UTF_8);
  }

  private List<Long> sessionIds() {
    return jdbc.sql("SELECT id FROM event_sessions WHERE event_id = :id ORDER BY starts_at")
        .param("id", eventId)
        .query(Long.class)
        .list();
  }

  private List<Long> seatIds(long session) {
    return events.findPrices(session).stream().map(SeatPrice::seatId).toList();
  }

  private MockHttpServletResponse prices(long session, String acceptEncoding) {
    return mvc.get()
        .uri("/api/sessions/%d/prices".formatted(session))
        .header("Accept-Encoding", acceptEncoding)
        .exchange()
        .getResponse();
  }

  private MvcTestResult pricesUnless(long session, String etag) {
    return mvc.get()
        .uri("/api/sessions/%d/prices".formatted(session))
        .header("If-None-Match", etag)
        .exchange();
  }

  private long createUser() {
    return jdbc.sql(
            "INSERT INTO users (email, password_hash) VALUES ('a@example.com', 'x') RETURNING id")
        .query(Long.class)
        .single();
  }

  private void hold(long session, long seat, long user, Instant until) {
    jdbc.sql(
            """
            UPDATE session_seats
            SET status = 'HELD', held_by = :user, hold_expires_at = :until::timestamptz
            WHERE session_id = :session AND seat_id = :seat
            """)
        .param("user", user)
        .param("until", until.toString())
        .param("session", session)
        .param("seat", seat)
        .update();
  }

  private void sell(long session, long seat, long user) {
    jdbc.sql(
            """
            WITH o AS (
              INSERT INTO orders (user_id, session_id, seat_ids, status, total, idempotency_key)
              VALUES (:user, :session, ARRAY[:seat], 'PAID', 50000, 'k') RETURNING id)
            UPDATE session_seats SET status = 'SOLD', order_id = (SELECT id FROM o)
            WHERE session_id = :session AND seat_id = :seat
            """)
        .param("user", user)
        .param("session", session)
        .param("seat", seat)
        .update();
  }
}
