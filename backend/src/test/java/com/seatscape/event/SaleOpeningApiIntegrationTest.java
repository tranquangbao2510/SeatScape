package com.seatscape.event;

import static com.seatscape.CsrfPair.csrf;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.jayway.jsonpath.JsonPath;
import com.seatscape.TestDatabase;
import com.seatscape.account.LoggedInUser;
import com.seatscape.event.EventRepository.Showing;
import com.seatscape.event.QueueRepository.AdminQueue;
import com.seatscape.event.QueueRepository.Turn;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MockMvcTester.MockMvcRequestBuilder;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

/** Suất hẹn giờ mở bán, và hàng chờ của suất đó. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class SaleOpeningApiIntegrationTest {

  private static final LocalDateTime START =
      LocalDate.now(EventFile.VIETNAM).plusDays(40).atTime(20, 0);
  private static final LocalDateTime OPENING = START.minusDays(30);
  private static final long HOUR_MS = 3_600_000;

  @Autowired MockMvcTester mvc;
  @Autowired EventRepository events;
  @Autowired QueueRepository queues;
  @Autowired JdbcClient jdbc;
  @Autowired UserDetailsService accounts;

  private LoggedInUser an;
  private LoggedInUser binh;
  private LoggedInUser admin;
  private long eventId;
  private long session;
  private List<Long> seats;

  @BeforeEach
  void scheduleASale() throws Exception {
    an = createUser("an@example.com", "USER");
    binh = createUser("binh@example.com", "USER");
    admin = createUser("quan-tri@example.com", "ADMIN");
    MvcTestResult created =
        send(
            mvc.post().uri("/api/admin/events"),
            admin,
            """
            {"title": "Đêm mở bán", "type": "MOVIE", "description": "Mô tả", "durationMinutes": 90}
            """);
    eventId = ((Number) read(created, "$.id")).longValue();
    assertThat(add(OPENING)).hasStatusOk();
    session = events.findById(eventId).orElseThrow().sessions().getFirst().id();
    seats =
        jdbc.sql("SELECT seat_id FROM session_seats WHERE session_id = :id ORDER BY seat_id")
            .param("id", session)
            .query(Long.class)
            .list();
  }

  @Test
  void aSessionIsAnnouncedBeforeItsSaleOpens() {
    Showing showing =
        events.findUpcoming().stream()
            .filter(event -> event.id() == eventId)
            .findFirst()
            .orElseThrow()
            .sessions()
            .getFirst();
    assertThat(showing.opensAt()).isEqualTo(instant(OPENING));
    assertThat(events.findById(eventId).orElseThrow().sessions().getFirst().opensAt())
        .isEqualTo(instant(OPENING));
    var detail = events.findSession(session).orElseThrow();
    assertThat(detail.onSale()).isFalse();
    assertThat(detail.opensAt()).isEqualTo(instant(OPENING));

    openNow();

    assertThat(events.findById(eventId).orElseThrow().sessions().getFirst().opensAt()).isNull();
    detail = events.findSession(session).orElseThrow();
    assertThat(detail.onSale()).isTrue();
    assertThat(detail.opensAt()).isNull();
  }

  @Test
  void seatsCanBeSeenAndRecommendedButNotHeldBeforeTheSaleOpens() {
    var body = assertThat(availability(an)).hasStatusOk().bodyJson();
    body.extractingPath("$.onSale").isEqualTo(false);
    long expected = Instant.now().until(instant(OPENING), ChronoUnit.MILLIS);
    body.extractingPath("$.opensInMs")
        .convertTo(Long.class)
        .satisfies(ms -> assertThat(ms).isCloseTo(expected, within(20_000L)));
    assertThat(mvc.get().uri(path("availability"))).hasStatusOk();
    assertThat(search(an)).hasStatusOk();

    MvcTestResult refused = hold(an, 0);

    assertThat(refused).hasStatus(409);
    assertThat(refused)
        .bodyJson()
        .extractingPath("$.opensInMs")
        .convertTo(Long.class)
        .satisfies(ms -> assertThat(ms).isPositive());
    assertThat(heldSeats()).isZero();
  }

  /**
   * Không có việc chạy nền nào phải mở giùm, và chờ đúng số mili giây đã báo thì chắc chắn mua
   * được.
   */
  @Test
  void theSaleOpensByItselfOnTime() throws Exception {
    opensIn("1 second");
    MvcTestResult refused = hold(an, 0);
    assertThat(refused).hasStatus(409);

    Thread.sleep(((Number) read(refused, "$.opensInMs")).longValue());

    assertThat(availability(an)).bodyJson().extractingPath("$.onSale").isEqualTo(true);
    assertThat(availability(an)).bodyJson().extractingPath("$.opensInMs").isNull();
    assertThat(hold(an, 0)).hasStatusOk();
  }

  @Test
  void aSessionThatHasEndedIsNotWaitingToOpen() {
    jdbc.sql("UPDATE event_sessions SET status = 'CANCELLED' WHERE id = :id")
        .param("id", session)
        .update();

    assertThat(availability(an)).bodyJson().extractingPath("$.opensInMs").isNull();
    assertThat(hold(an, 0)).hasStatus(410);
    assertThat(search(an)).hasStatus(410);
    assertThat(events.findSession(session).orElseThrow().opensAt()).isNull();
  }

  @Test
  void theAdminSeesAndChangesTheOpeningTime() throws Exception {
    MvcTestResult event = managed();
    assertThat((String) read(event, "$.sessions[0].saleOpensAt"))
        .isEqualTo(instant(OPENING).toString());
    assertThat((Boolean) read(event, "$.sessions[0].isOpen")).isFalse();

    assertThat(change(OPENING.plusDays(1))).hasStatus(204);
    assertThat(events.findSession(session).orElseThrow().opensAt())
        .isEqualTo(instant(OPENING.plusDays(1)));
    // Trang đang mở thấy số này đổi thì tự tải lại.
    assertThat(availability(an)).bodyJson().extractingPath("$.sessionRevision").isEqualTo(1);

    assertThat(change(null)).hasStatus(204);
    assertThat(hold(an, 0)).hasStatusOk();
  }

  @Test
  void everyNewSessionGetsTheSameOpeningTime() {
    assertThat(
            send(
                mvc.post().uri("/api/admin/events/%d/sessions".formatted(eventId)),
                admin,
                json("[\"%s\", \"%s\"]".formatted(START.plusDays(1), START.plusDays(2)), OPENING)))
        .hasStatusOk();

    assertThat(events.findById(eventId).orElseThrow().sessions())
        .hasSize(3)
        .allMatch(it -> it.opensAt().equals(instant(OPENING)));
  }

  @Test
  void rejectsOpeningTimesThatMakeNoSense() {
    LocalDateTime past = LocalDateTime.now(EventFile.VIETNAM).minusMinutes(1);
    for (LocalDateTime opening : List.of(past, START, START.plusMinutes(1))) {
      assertThat(change(opening)).hasStatus(400);
    }
    assertThat(
            send(
                mvc.post().uri("/api/admin/events/%d/sessions".formatted(eventId)),
                admin,
                json("[\"%s\"]".formatted(START.plusDays(1)), START.plusDays(1))))
        .hasStatus(400);
    // Dời giờ diễn lên trước giờ mở bán cũng không được, dù giờ mở bán vẫn như cũ.
    assertThat(changeTo(OPENING.minusDays(1), OPENING)).hasStatus(400);
    assertThat(events.findSession(session).orElseThrow().opensAt()).isEqualTo(instant(OPENING));
  }

  @Test
  void anOpeningTimeThatHasPassedDoesNotBlockLaterChanges() {
    LocalDateTime passed = OPENING.minusDays(20);
    jdbc.sql("UPDATE event_sessions SET sale_opens_at = :time WHERE id = :id")
        .param("time", passed.atZone(EventFile.VIETNAM).toOffsetDateTime())
        .param("id", session)
        .update();
    assertThat(hold(an, 0)).hasStatusOk();

    // Chỉ đổi giá, giờ mở bán gửi lại y nguyên.
    assertThat(change(passed)).hasStatus(204);
    assertThat(availability(an)).bodyJson().extractingPath("$.onSale").isEqualTo(true);
  }

  @Test
  void theOpeningTimeIsFixedOnceSomeoneHoldsSeats() {
    openNow();
    hold(an, 0);

    assertThat(change(OPENING)).hasStatus(409);
    assertThat(change(null)).hasStatus(409);

    assertThat(availability(an)).bodyJson().extractingPath("$.onSale").isEqualTo(true);
  }

  @Test
  void theQueueStartsBeforeTheSaleButLetsNobodyIn() {
    allowInside(5);

    // Vào xem trước thì tới giờ mới vào hàng, tức là ai mạng nhanh hơn thì đứng trước.
    assertThat(availability(an)).hasStatus(403);
    assertThat(availability(an)).bodyJson().extractingPath("$.mustQueue").isEqualTo(true);
    Turn turn = join(an);
    assertThat(turn.inside()).isFalse();
    assertThat(turn.opensInMs()).isGreaterThan(HOUR_MS);
    // Hỏi lại bao nhiêu lần cũng vậy.
    assertThat(join(an).inside()).isFalse();
    assertThat(hold(an, 0)).hasStatus(409);
    assertThat(queueInAdmin())
        .extracting(AdminQueue::opensAt, AdminQueue::inside, AdminQueue::waiting)
        .containsExactly(instant(OPENING), 0, 1);

    openNow();

    assertThat(join(an)).isEqualTo(new Turn(true, 0, null));
    assertThat(hold(an, 0)).hasStatusOk();
  }

  @Test
  void whoeverCameBeforeTheOpeningGoesFirst() {
    allowInside(1);
    join(an);
    openNow();

    // Bình tới sau, nhưng bấm trước.
    assertThat(join(binh)).isEqualTo(new Turn(false, 1, null));
    assertThat(join(an).inside()).isTrue();
    assertThat(join(binh)).isEqualTo(new Turn(false, 0, null));
  }

  /** Bốc thăm: tới sớm nhất không có nghĩa là đứng đầu. */
  @Test
  void placesBeforeTheOpeningAreDrawnByLot() {
    allowInside(1);
    List<Long> arrivals = new ArrayList<>();
    for (int i = 0; i < 40; i++) {
      LoggedInUser user = createUser("khach-%d@example.com".formatted(i), "USER");
      arrivals.add(user.getId());
      queues.join(session, user.getId());
    }

    List<Long> order = queueOrder();

    assertThat(order).containsExactlyInAnyOrderElementsOf(arrivals).isNotEqualTo(arrivals);
    // Hỏi lại thì không được bốc lại.
    arrivals.forEach(id -> queues.join(session, id));
    assertThat(queueOrder()).isEqualTo(order);
    Set<Long> firstHalf = new HashSet<>(order.subList(0, 20));
    assertThat(firstHalf).isNotEqualTo(new HashSet<>(arrivals.subList(0, 20)));
  }

  @Test
  void whoeverWasAwayWhenTheSaleOpenedLosesTheDraw() {
    allowInside(1);
    join(an);
    jdbc.sql("UPDATE queue_entries SET seen_at = statement_timestamp() - interval '1 hour'")
        .update();
    openNow();
    join(binh);

    assertThat(join(an)).isEqualTo(new Turn(false, 0, null));
    assertThat(queueOrder()).containsExactly(binh.getId(), an.getId());
  }

  @Test
  void openingRightAwayAlsoDropsWhoeverIsAway() {
    allowInside(1);
    join(an);
    jdbc.sql("UPDATE queue_entries SET seen_at = statement_timestamp() - interval '1 hour'")
        .update();
    join(binh);

    assertThat(change(null)).hasStatus(204);

    assertThat(queueOrder()).containsExactly(binh.getId());
    join(an);
    assertThat(queueOrder()).containsExactly(binh.getId(), an.getId());
  }

  @Test
  void postponingTheOpeningStartsTheQueueOver() {
    openNow();
    allowInside(1);
    assertThat(join(an).inside()).isTrue();

    assertThat(change(OPENING)).hasStatus(204);

    assertThat(queueOrder()).isEmpty();
    assertThat(availability(an)).hasStatus(403);
    assertThat(join(an).inside()).isFalse();
    // Dời thêm lần nữa lúc còn đang chờ thì ai cũng giữ nguyên chỗ.
    assertThat(change(OPENING.plusDays(1))).hasStatus(204);
    assertThat(queueOrder()).containsExactly(an.getId());
  }

  private void allowInside(int people) {
    assertThat(queues.setMaxInside(session, people)).isTrue();
  }

  private Turn join(LoggedInUser user) {
    return queues.join(session, user.getId()).orElseThrow();
  }

  private List<Long> queueOrder() {
    return jdbc.sql("SELECT user_id FROM queue_entries WHERE session_id = :id ORDER BY place")
        .param("id", session)
        .query(Long.class)
        .list();
  }

  private AdminQueue queueInAdmin() {
    return queues.findForAdmin().stream()
        .filter(queue -> queue.sessionId() == session)
        .findFirst()
        .orElseThrow();
  }

  private void openNow() {
    opensIn("0 seconds");
  }

  private void opensIn(String interval) {
    jdbc.sql(
            """
            UPDATE event_sessions SET sale_opens_at = statement_timestamp() + :interval::interval
            WHERE id = :id
            """)
        .param("interval", interval)
        .param("id", session)
        .update();
  }

  private int heldSeats() {
    return jdbc.sql("SELECT count(*) FROM session_seats WHERE session_id = :id AND held_by > 0")
        .param("id", session)
        .query(Integer.class)
        .single();
  }

  private MvcTestResult managed() {
    return mvc.get().uri("/api/admin/events/" + eventId).with(user(admin)).exchange();
  }

  private MvcTestResult add(LocalDateTime opening) {
    return send(
        mvc.post().uri("/api/admin/events/%d/sessions".formatted(eventId)),
        admin,
        json("[\"%s\"]".formatted(START), opening));
  }

  private MvcTestResult change(LocalDateTime opening) {
    return changeTo(START, opening);
  }

  private MvcTestResult changeTo(LocalDateTime start, LocalDateTime opening) {
    return send(
        mvc.put().uri("/api/admin/sessions/" + session),
        admin,
        json("\"%s\"".formatted(start), opening));
  }

  private static String json(String startsAt, LocalDateTime opening) {
    return """
    {"venueCode": "cinema-01", "startsAt": %s, "saleOpensAt": %s,
     "prices": [{"section": "MAIN", "price": 50000}]}
    """
        .formatted(startsAt, opening == null ? "null" : "\"%s\"".formatted(opening));
  }

  private MvcTestResult availability(LoggedInUser user) {
    return mvc.get().uri(path("availability")).with(user(user)).exchange();
  }

  private MvcTestResult hold(LoggedInUser user, int seat) {
    return send(
        mvc.post().uri(path("holds")), user, "{\"seatIds\": [%d]}".formatted(seats.get(seat)));
  }

  private MvcTestResult search(LoggedInUser user) {
    return send(
        mvc.post().uri(path("recommendations")),
        user,
        """
        {"partySize": 1, "mustSitTogether": true, "distancePreference": "ANY", "priorities": []}
        """);
  }

  private MvcTestResult send(MockMvcRequestBuilder request, LoggedInUser user, String body) {
    return request
        .contentType(MediaType.APPLICATION_JSON)
        .content(body)
        .with(user(user))
        .with(csrf())
        .exchange();
  }

  private static <T> T read(MvcTestResult response, String path) throws Exception {
    return JsonPath.read(response.getResponse().getContentAsString(StandardCharsets.UTF_8), path);
  }

  private String path(String what) {
    return "/api/sessions/%d/%s".formatted(session, what);
  }

  private static Instant instant(LocalDateTime time) {
    return time.atZone(EventFile.VIETNAM).toInstant();
  }

  private LoggedInUser createUser(String email, String role) {
    jdbc.sql("INSERT INTO users (email, password_hash, role) VALUES (:email, 'x', :role)")
        .param("email", email)
        .param("role", role)
        .update();
    return (LoggedInUser) accounts.loadUserByUsername(email);
  }
}
