package com.seatscape.event;

import static com.seatscape.CsrfPair.csrf;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.seatscape.TestDatabase;
import com.seatscape.account.LoggedInUser;
import com.seatscape.event.QueueRepository.AdminQueue;
import com.seatscape.event.QueueRepository.Turn;
import java.util.Arrays;
import java.util.List;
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

/** Từng người một. Nhiều người cùng lúc thì xem {@link QueueConcurrencyTest}. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class QueueApiIntegrationTest {

  private static final Turn INSIDE = new Turn(true, 0, null);
  private static final long TEN_MINUTES = 600_000;

  /** Máy chậm thì từ lúc vào tới lúc xem lại mất một lúc. */
  private static final long SLACK = 20_000;

  @Autowired MockMvcTester mvc;
  @Autowired QueueRepository queues;
  @Autowired JdbcClient jdbc;
  @Autowired UserDetailsService accounts;

  private LoggedInUser an;
  private LoggedInUser binh;
  private LoggedInUser chi;
  private LoggedInUser admin;
  private long session;
  private List<Long> seats;

  @BeforeEach
  void createUsers() {
    an = createUser("an@example.com", "USER");
    binh = createUser("binh@example.com", "USER");
    chi = createUser("chi@example.com", "USER");
    admin = createUser("quan-tri@example.com", "ADMIN");
    session = jdbc.sql("SELECT min(id) FROM event_sessions").query(Long.class).single();
    seats =
        jdbc.sql("SELECT seat_id FROM session_seats WHERE session_id = :id ORDER BY seat_id")
            .param("id", session)
            .query(Long.class)
            .list();
  }

  @Test
  void withoutAQueueEveryoneChoosesSeatsRightAway() {
    assertThat(mvc.get().uri(path("availability"))).hasStatusOk();
    assertThat(availability(an)).bodyJson().extractingPath("$.visitMsLeft").isNull();
    assertThat(join(an)).isEqualTo(INSIDE);
    assertThat(hold(an, 0)).hasStatusOk();
    assertThat(jdbc.sql("SELECT count(*) FROM queue_entries").query(Integer.class).single())
        .isZero();
  }

  @Test
  void whoeverIsNotInsideCanNeitherSeeNorHoldNorSearchSeats() {
    allowInside(1);
    join(an);
    join(binh);

    for (LoggedInUser outside : List.of(binh, chi)) {
      assertMustQueue(availability(outside));
      assertMustQueue(hold(outside, 0));
      assertMustQueue(search(outside));
      // Bỏ giữ thì được trả lời kèm tình trạng ghế, nên cũng phải chặn.
      assertMustQueue(release(outside));
    }
    assertMustQueue(mvc.get().uri(path("availability")).exchange());

    assertThat(availability(an)).hasStatusOk();
    assertThat(search(an)).hasStatusOk();
    assertThat(hold(an, 0)).hasStatusOk();
  }

  @Test
  void peopleEnterInTheOrderTheyArrived() {
    allowInside(1);

    assertThat(join(an)).isEqualTo(INSIDE);
    assertThat(join(binh)).isEqualTo(new Turn(false, 0, null));
    assertThat(join(chi)).isEqualTo(new Turn(false, 1, null));
    // Hỏi lại thì vẫn đứng chỗ cũ.
    assertThat(join(binh)).isEqualTo(new Turn(false, 0, null));

    endVisit(an);
    // Có chỗ trống, nhưng chỗ đó là của người đứng trước.
    assertThat(join(chi)).isEqualTo(new Turn(false, 1, null));
    assertThat(join(binh)).isEqualTo(INSIDE);
    assertThat(join(chi)).isEqualTo(new Turn(false, 0, null));
  }

  @Test
  void aVisitLastsTenMinutesThenGoesToTheEndOfTheQueue() {
    allowInside(1);
    join(an);
    join(binh);
    assertThat(queues.findMsLeft(session, an.getId()).orElseThrow())
        .isBetween(TEN_MINUTES - SLACK, TEN_MINUTES);
    assertThat(availability(an))
        .bodyJson()
        .extractingPath("$.visitMsLeft")
        .convertTo(Long.class)
        .satisfies(ms -> assertThat(ms).isBetween(TEN_MINUTES - SLACK, TEN_MINUTES));

    endVisit(an);

    assertMustQueue(availability(an));
    assertMustQueue(hold(an, 0));
    assertThat(join(an)).isEqualTo(new Turn(false, 1, null));
    assertThat(join(binh)).isEqualTo(INSIDE);
  }

  @Test
  void askingAgainWhileInsideDoesNotProlongTheVisit() {
    allowInside(1);
    join(an);
    jdbc.sql(
            """
            UPDATE queue_entries SET admitted_until = statement_timestamp() + interval '1 minute'
            """)
        .update();

    assertThat(join(an)).isEqualTo(INSIDE);
    assertThat(queues.findMsLeft(session, an.getId()).orElseThrow()).isLessThanOrEqualTo(60_000);
  }

  @Test
  void whoeverHoldsSeatsCanStayToPayAfterTheVisitEnds() {
    allowInside(1);
    join(an);
    join(binh);
    hold(an, 0, 1);
    endVisit(an);

    // Vẫn chiếm một chỗ, nên người sau chưa vào được.
    assertThat(join(binh)).isEqualTo(new Turn(false, 0, null));
    assertThat(join(an)).isEqualTo(INSIDE);
    assertThat(availability(an)).hasStatusOk();
    assertThat(availability(an)).bodyJson().extractingPath("$.visitMsLeft").isNull();
    // Đổi ghế được, vì vẫn dùng giờ giữ còn lại.
    assertThat(hold(an, 1, 2)).hasStatusOk();
    assertThat(buy(an, 1, 2)).hasStatusOk();
  }

  @Test
  void releasingTheSeatsAfterTheVisitEndsMeansLeaving() {
    allowInside(1);
    join(an);
    join(binh);
    hold(an, 0);
    endVisit(an);

    assertThat(release(an)).hasStatusOk();

    assertMustQueue(release(an));
    assertMustQueue(hold(an, 1));
    assertThat(join(binh)).isEqualTo(INSIDE);
  }

  @Test
  void payingMakesRoomForTheNextPerson() {
    allowInside(1);
    join(an);
    join(binh);
    hold(an, 0);

    assertThat(buy(an, 0)).hasStatusOk();

    assertThat(join(binh)).isEqualTo(INSIDE);
    assertThat(join(an)).isEqualTo(new Turn(false, 0, null));
  }

  @Test
  void whoeverIsAwayIsPassedByButKeepsTheirPlace() {
    allowInside(1);
    join(an);
    join(binh);
    join(chi);
    jdbc.sql(
            """
            UPDATE queue_entries SET seen_at = statement_timestamp() - interval '121 seconds'
            WHERE user_id = :binh
            """)
        .param("binh", binh.getId())
        .update();

    assertThat(join(chi)).isEqualTo(new Turn(false, 0, null));
    assertThat(join(binh)).isEqualTo(new Turn(false, 0, null));
    assertThat(join(chi)).isEqualTo(new Turn(false, 1, null));
  }

  @Test
  void whoeverHeldSeatsBeforeTheQueueStartedIsAlreadyInside() {
    hold(an, 0);
    allowInside(1);

    assertThat(availability(an)).hasStatusOk();
    assertThat(join(binh)).isEqualTo(new Turn(false, 0, null));
    assertThat(queueOf(session)).extracting(AdminQueue::inside).isEqualTo(1);
  }

  @Test
  void eachSessionHasItsOwnQueue() {
    long other = jdbc.sql("SELECT max(id) FROM event_sessions").query(Long.class).single();
    allowInside(1);
    join(an);
    join(binh);
    queues.setMaxInside(other, 1);

    assertThat(queues.join(other, binh.getId())).contains(INSIDE);
    assertMustQueue(hold(binh, 0));
  }

  @Test
  void aSessionThatIsNoLongerOnSaleHasNoQueue() {
    allowInside(1);
    join(an);
    jdbc.sql("UPDATE event_sessions SET starts_at = now() - interval '1 minute' WHERE id = :id")
        .param("id", session)
        .update();

    assertThat(join(binh)).isEqualTo(INSIDE);
    assertThat(availability(binh)).bodyJson().extractingPath("$.onSale").isEqualTo(false);
    assertThat(hold(binh, 0)).hasStatus(410);
    assertThat(change("{\"maxInside\": 5}", admin)).hasStatus(404);
  }

  @Test
  void theAdminTurnsTheQueueOnAndOff() {
    assertThat(queueOf(session)).extracting(AdminQueue::maxInside).isNull();

    assertThat(change("{\"maxInside\": 1}", admin)).hasStatus(204);
    join(an);
    join(binh);
    assertThat(queueOf(session))
        .extracting(AdminQueue::maxInside, AdminQueue::inside, AdminQueue::waiting)
        .containsExactly(1, 1, 1);

    // Nới ra thì người đang chờ vào được, và không ai mất chỗ.
    assertThat(change("{\"maxInside\": 2}", admin)).hasStatus(204);
    assertThat(join(binh)).isEqualTo(INSIDE);
    // Bớt lại thì không ai bị đuổi, chỉ là người mới chưa vào được.
    assertThat(change("{\"maxInside\": 1}", admin)).hasStatus(204);
    assertThat(availability(binh)).hasStatusOk();
    assertThat(join(chi)).isEqualTo(new Turn(false, 0, null));

    assertThat(change("{\"maxInside\": null}", admin)).hasStatus(204);
    assertThat(hold(chi, 0)).hasStatusOk();

    // Bật lại là hàng mới: người đang giữ ghế thì ở trong, còn lại xếp từ đầu.
    assertThat(change("{\"maxInside\": 1}", admin)).hasStatus(204);
    assertThat(join(binh)).isEqualTo(new Turn(false, 0, null));
    assertThat(join(an)).isEqualTo(new Turn(false, 1, null));
  }

  @Test
  void onlyTheAdminChangesQueuesAndOnlyMembersJoin() {
    assertThat(mvc.post().uri(path("queue")).with(csrf())).hasStatus(401);
    assertThat(change("{\"maxInside\": 1}", an)).hasStatus(403);
    assertThat(mvc.get().uri("/api/admin/queues").with(user(an))).hasStatus(403);
    assertThat(mvc.get().uri("/api/admin/queues").with(user(admin))).hasStatusOk();
    assertThat(queueOf(session)).extracting(AdminQueue::maxInside).isNull();
  }

  @Test
  void rejectsBadRequests() {
    assertThat(change("{\"maxInside\": 0}", admin)).hasStatus(400);
    assertThat(change("{\"maxInside\": 10001}", admin)).hasStatus(400);
    assertThat(change("{\"maxInside\": 1.5}", admin)).hasStatus(400);
    assertThat(send(mvc.post().uri("/api/sessions/0/queue"), an)).hasStatus(404);
  }

  private void allowInside(int people) {
    assertThat(queues.setMaxInside(session, people)).isTrue();
  }

  private Turn join(LoggedInUser user) {
    return queues.join(session, user.getId()).orElseThrow();
  }

  /** Cho hết thời gian chọn ghế ngay bây giờ. */
  private void endVisit(LoggedInUser user) {
    jdbc.sql(
            "UPDATE queue_entries SET admitted_until = statement_timestamp() WHERE user_id = :user")
        .param("user", user.getId())
        .update();
  }

  private AdminQueue queueOf(long sessionId) {
    return queues.findForAdmin().stream()
        .filter(queue -> queue.sessionId() == sessionId)
        .findFirst()
        .orElseThrow();
  }

  private static void assertMustQueue(MvcTestResult response) {
    assertThat(response).hasStatus(403);
    assertThat(response).bodyJson().extractingPath("$.mustQueue").isEqualTo(true);
  }

  private MvcTestResult availability(LoggedInUser user) {
    return mvc.get().uri(path("availability")).with(user(user)).exchange();
  }

  private MvcTestResult hold(LoggedInUser user, int... indexes) {
    return send(mvc.post().uri(path("holds")), user, "{\"seatIds\": %s}".formatted(ids(indexes)));
  }

  private MvcTestResult release(LoggedInUser user) {
    return send(mvc.delete().uri(path("holds")), user);
  }

  private MvcTestResult search(LoggedInUser user) {
    return send(
        mvc.post().uri(path("recommendations")),
        user,
        """
        {"partySize": 1, "mustSitTogether": true, "distancePreference": "ANY",
         "priorities": []}
        """);
  }

  private MvcTestResult buy(LoggedInUser user, int... indexes) {
    long total =
        jdbc.sql("SELECT sum(price) FROM session_seats WHERE held_by = :user")
            .param("user", user.getId())
            .query(Long.class)
            .single();
    return send(
        mvc.post().uri("/api/orders"),
        user,
        """
        {"sessionId": %d, "seatIds": %s, "total": %d, "idempotencyKey": "k",
         "simulatedPayment": "SUCCESS"}
        """
            .formatted(session, ids(indexes), total));
  }

  private MvcTestResult change(String settings, LoggedInUser user) {
    return send(mvc.put().uri("/api/admin/sessions/%d/queue".formatted(session)), user, settings);
  }

  private MvcTestResult send(MockMvcRequestBuilder request, LoggedInUser user) {
    return request.with(user(user)).with(csrf()).exchange();
  }

  private MvcTestResult send(MockMvcRequestBuilder request, LoggedInUser user, String body) {
    return send(request.contentType(MediaType.APPLICATION_JSON).content(body), user);
  }

  private String path(String what) {
    return "/api/sessions/%d/%s".formatted(session, what);
  }

  private List<Long> ids(int... indexes) {
    return Arrays.stream(indexes).mapToObj(seats::get).toList();
  }

  private LoggedInUser createUser(String email, String role) {
    jdbc.sql("INSERT INTO users (email, password_hash, role) VALUES (:email, 'x', :role)")
        .param("email", email)
        .param("role", role)
        .update();
    return (LoggedInUser) accounts.loadUserByUsername(email);
  }
}
