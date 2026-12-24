package com.seatscape.order;

import static com.seatscape.CsrfPair.csrf;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.seatscape.CancelledSession;
import com.seatscape.TestDatabase;
import com.seatscape.account.LoggedInUser;
import com.seatscape.event.HoldRepository;
import com.seatscape.event.HoldRepository.Hold;
import com.seatscape.order.OrderRepository.Ticket;
import com.seatscape.order.OrderService.Purchase;
import com.seatscape.order.OrderService.SimulatedPayment;
import java.time.OffsetDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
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
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

/** Từng vé một. Nhiều cửa quét cùng lúc thì xem {@link CheckInConcurrencyTest}. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class CheckInApiIntegrationTest {

  @Autowired MockMvcTester mvc;
  @Autowired HoldRepository holds;
  @Autowired OrderService orders;
  @Autowired OrderRepository orderRepository;
  @Autowired CancellationService cancellations;
  @Autowired JdbcClient jdbc;
  @Autowired UserDetailsService accounts;

  private LoggedInUser an;
  private LoggedInUser admin;
  private long session;
  private long otherSession;

  @BeforeEach
  void createUsers() {
    an = createUser("an@example.com", "USER");
    admin = createUser("admin@example.com", "ADMIN");
    session = jdbc.sql("SELECT min(id) FROM event_sessions").query(Long.class).single();
    otherSession = jdbc.sql("SELECT max(id) FROM event_sessions").query(Long.class).single();
  }

  @Test
  void aTicketLetsOnePersonInOnce() {
    List<Ticket> tickets = buy(session, 2);
    String code = tickets.getFirst().qrToken().toString();
    assertThat(attendance(session)).isEqualTo("{\"tickets\":2,\"admitted\":0}");

    var first = scan(session, code);

    assertThat(first).hasStatusOk();
    var body = assertThat(first).bodyJson();
    body.extractingPath("$.result").isEqualTo("ADMITTED");
    body.extractingPath("$.ticket.id").isEqualTo((int) tickets.getFirst().id());
    body.extractingPath("$.ticket.seat.number").isEqualTo(tickets.getFirst().seat().number());
    body.extractingPath("$.ticket.usedAt").asString().endsWith("Z");
    body.extractingPath("$.attendance.admitted").isEqualTo(1);

    var usedAt = usedAt(tickets.getFirst());
    var second = scan(session, code);
    assertThat(second).bodyJson().extractingPath("$.result").isEqualTo("ALREADY_USED");
    assertThat(second).bodyJson().extractingPath("$.attendance.admitted").isEqualTo(1);
    // Quét lại không được đổi giờ vào, vì nhân viên dựa vào giờ đó để phân xử.
    assertThat(usedAt(tickets.getFirst())).isEqualTo(usedAt);

    assertThat(resultOf(session, tickets.getLast().qrToken().toString())).isEqualTo("ADMITTED");
    assertThat(attendance(session)).isEqualTo("{\"tickets\":2,\"admitted\":2}");
  }

  @Test
  void theBuyerSeesWhichTicketsWereUsed() {
    List<Ticket> tickets = buy(session, 2);
    scan(session, tickets.getFirst().qrToken().toString());

    long order = orderRepository.findByUser(an.getId()).getFirst().id();
    var seen = orderRepository.findByIdAndUser(order, an.getId()).orElseThrow().tickets();

    assertThat(seen.getFirst().usedAt()).isNotNull();
    assertThat(seen.getLast().usedAt()).isNull();
  }

  @Test
  void aTicketForAnotherSessionIsRefusedAndStaysUsable() {
    Ticket ticket = buy(otherSession, 1).getFirst();
    String code = ticket.qrToken().toString();

    var refused = scan(session, code);

    assertThat(refused).bodyJson().extractingPath("$.result").isEqualTo("WRONG_SESSION");
    // Để nhân viên chỉ khách sang đúng suất của họ.
    assertThat(refused)
        .bodyJson()
        .extractingPath("$.ticket.sessionId")
        .isEqualTo((int) otherSession);
    assertThat(usedAt(ticket)).isNull();
    assertThat(resultOf(otherSession, code)).isEqualTo("ADMITTED");
    // Đã dùng rồi mà mang sang suất khác thì vẫn là sai suất.
    assertThat(resultOf(session, code)).isEqualTo("WRONG_SESSION");
  }

  @Test
  void cancelledTicketsAndSessionsAreRefused() {
    List<Ticket> tickets = buy(session, 2);
    jdbc.sql("UPDATE event_sessions SET starts_at = now() + interval '3 days' WHERE id = :id")
        .param("id", session)
        .update();
    long order = orderRepository.findByUser(an.getId()).getFirst().id();
    cancellations.cancelTickets(an.getId(), order, Set.of(tickets.getFirst().id()));
    var refused = scan(session, tickets.getFirst().qrToken().toString());
    assertThat(refused).bodyJson().extractingPath("$.result").isEqualTo("CANCELLED");
    assertThat(refused).bodyJson().extractingPath("$.ticket.cancelledAt").isNotNull();
    assertThat(attendance(session)).isEqualTo("{\"tickets\":1,\"admitted\":0}");

    cancellations.cancelSession(admin.getId(), session, "Mất điện");
    assertThat(resultOf(session, tickets.getLast().qrToken().toString())).isEqualTo("CANCELLED");
    assertThat(tickets).allSatisfy(ticket -> assertThat(usedAt(ticket)).isNull());
  }

  @Test
  void anyOtherQrCodeIsNotATicket() {
    buy(session, 1);
    for (String code :
        List.of(
            UUID.randomUUID().toString(),
            "",
            "1-1-1-1-1",
            "https://example.com/ve",
            "' OR 1=1 --",
            "a\\u0000b",
            "x".repeat(5000))) {
      var answer = scan(session, code);
      assertThat(answer).as(code).hasStatusOk();
      assertThat(answer).bodyJson().extractingPath("$.result").isEqualTo("UNKNOWN");
      assertThat(answer).bodyJson().extractingPath("$.ticket").isNull();
    }
    assertThat(attendance(session)).isEqualTo("{\"tickets\":1,\"admitted\":0}");
  }

  /** Mã gõ tay hay từ máy quét cầm tay có thể là chữ hoa và thừa dấu cách. */
  @Test
  void capitalLettersAndSpacesDoNotMatter() {
    String code = buy(session, 1).getFirst().qrToken().toString();
    assertThat(resultOf(session, "  " + code.toUpperCase() + " ")).isEqualTo("ADMITTED");
  }

  /** Khách tới muộn vẫn phải vào được. */
  @Test
  void ticketsStillWorkAfterTheShowHasStarted() {
    String code = buy(session, 1).getFirst().qrToken().toString();
    jdbc.sql("UPDATE event_sessions SET starts_at = now() - interval '20 minutes' WHERE id = :id")
        .param("id", session)
        .update();
    assertThat(resultOf(session, code)).isEqualTo("ADMITTED");
  }

  @Test
  void staffCheckTicketsButNeverSeeMoney() {
    LoggedInUser staff = createUser("binh@example.com", "STAFF");
    String code = buy(session, 1).getFirst().qrToken().toString();

    var sessions = mvc.get().uri("/api/admin/sessions/at-door").with(user(staff)).exchange();
    var attendance = mvc.get().uri(path(session)).with(user(staff)).exchange();
    var scanned = scanAs(staff, session, code);

    assertThat(scanned).bodyJson().extractingPath("$.result").isEqualTo("ADMITTED");
    for (var answer : List.of(sessions, attendance, scanned)) {
      assertThat(answer).hasStatusOk();
      assertThat(new String(answer.getResponse().getContentAsByteArray()))
          .doesNotContain("revenue", "price", "total", "an@example.com", code);
    }
  }

  @Test
  void theDoorListsSessionsThatPeopleCanStillEnter() {
    buy(session, 2);
    jdbc.sql("UPDATE event_sessions SET starts_at = now() - interval '11 hours' WHERE id = :id")
        .param("id", session)
        .update();
    assertThat(sessionsAtDoor())
        .startsWith("[{\"id\":" + session + ",")
        .contains("\"soldSeats\":2}");

    jdbc.sql("UPDATE event_sessions SET starts_at = now() - interval '13 hours' WHERE id = :id")
        .param("id", session)
        .update();
    CancelledSession.mark(jdbc, otherSession);
    assertThat(sessionsAtDoor())
        .doesNotContain("\"id\":" + session + ",", "\"id\":" + otherSession + ",")
        .contains("\"soldSeats\":0}");
  }

  private String sessionsAtDoor() {
    var answer = mvc.get().uri("/api/admin/sessions/at-door").with(user(admin)).exchange();
    assertThat(answer).hasStatusOk();
    return new String(answer.getResponse().getContentAsByteArray());
  }

  @Test
  void buyersAndStrangersCannotCheckTickets() {
    Ticket ticket = buy(session, 1).getFirst();
    String code = ticket.qrToken().toString();

    assertThat(scanAs(an, session, code)).hasStatus(403);
    assertThat(mvc.get().uri(path(session)).with(user(an))).hasStatus(403);
    assertThat(mvc.get().uri(path(session))).hasStatus(401);
    assertThat(
            mvc.post()
                .uri(path(session))
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(bodyOf(code)))
        .hasStatus(401);
    // Thiếu mã CSRF: trang web khác không mượn được phiên của quản trị để đốt vé.
    assertThat(
            mvc.post()
                .uri(path(session))
                .with(user(admin))
                .contentType(MediaType.APPLICATION_JSON)
                .content(bodyOf(code)))
        .hasStatus(403);
    assertThat(usedAt(ticket)).isNull();
  }

  @Test
  void rejectsMissingCodesAndSessions() {
    String code = buy(session, 1).getFirst().qrToken().toString();
    assertThat(scan(0, code)).hasStatus(404);
    assertThat(mvc.get().uri(path(0)).with(user(admin))).hasStatus(404);
    for (String bad : List.of("{}", "{\"code\": null}", "")) {
      assertThat(post(admin, session, bad)).as(bad).hasStatus(400);
    }
  }

  @Test
  void aMistakenScanIsGivenBackOnceAndLeavesATrace() {
    LoggedInUser staff = createUser("binh@example.com", "STAFF");
    Ticket ticket = buy(session, 1).getFirst();
    String code = ticket.qrToken().toString();
    scanAs(staff, session, code);
    String usedAt = usedAtOf(ticket);

    var answer = giveBack(admin, session, ticket.id(), usedAt, " Quét nhầm người ");

    assertThat(answer).hasStatusOk();
    var body = assertThat(answer).bodyJson();
    body.extractingPath("$.admitted").asArray().isEmpty();
    body.extractingPath("$.returned").asArray().hasSize(1);
    body.extractingPath("$.returned[0].admission.ticketId").isEqualTo((int) ticket.id());
    body.extractingPath("$.returned[0].admission.usedAt").isEqualTo(usedAt);
    body.extractingPath("$.returned[0].admission.usedBy").isEqualTo("binh@example.com");
    body.extractingPath("$.returned[0].returnedBy").isEqualTo("admin@example.com");
    body.extractingPath("$.returned[0].reason").isEqualTo("Quét nhầm người");
    assertThat(usedAt(ticket)).isNull();
    assertThat(attendance(session)).isEqualTo("{\"tickets\":1,\"admitted\":0}");

    // Bấm hai lần thì lần sau không làm gì.
    assertThat(giveBack(admin, session, ticket.id(), usedAt, "Lần hai")).hasStatus(409);

    // Vé dùng lại được, và người ở cửa biết là nó từng được trả.
    var again = scan(session, code);
    assertThat(again).bodyJson().extractingPath("$.result").isEqualTo("ADMITTED");
    assertThat(again).bodyJson().extractingPath("$.ticket.returnedAt").asString().endsWith("Z");
    assertThat(resultOf(session, code)).isEqualTo("ALREADY_USED");
  }

  /** Trong lúc quản trị đang xem, vé đã được trả rồi khách thật vào: không được xoá lần vào đó. */
  @Test
  void anOldScanCannotCancelANewerOne() {
    Ticket ticket = buy(session, 1).getFirst();
    scan(session, ticket.qrToken().toString());
    String old = usedAtOf(ticket);
    jdbc.sql("UPDATE tickets SET used_at = used_at + interval '1 minute' WHERE id = :id")
        .param("id", ticket.id())
        .update();

    assertThat(giveBack(admin, session, ticket.id(), old, "Nhầm")).hasStatus(409);
    assertThat(usedAt(ticket)).isNotNull();
  }

  @Test
  void onlyUsedTicketsOfThisRunningSessionCanBeGivenBack() {
    List<Ticket> tickets = buy(session, 2);
    Ticket used = tickets.getFirst();
    scan(session, used.qrToken().toString());
    String usedAt = usedAtOf(used);

    assertThat(giveBack(admin, session, tickets.getLast().id(), usedAt, "Nhầm")).hasStatus(409);
    assertThat(giveBack(admin, otherSession, used.id(), usedAt, "Nhầm")).hasStatus(409);
    assertThat(giveBack(admin, 0, used.id(), usedAt, "Nhầm")).hasStatus(404);
    for (String reason : List.of("", "  ", "x".repeat(201), "a\\u0000b")) {
      assertThat(giveBack(admin, session, used.id(), usedAt, reason)).as(reason).hasStatus(400);
    }
    jdbc.sql("UPDATE event_sessions SET starts_at = now() + interval '3 days' WHERE id = :id")
        .param("id", session)
        .update();
    cancellations.cancelSession(admin.getId(), session, "Mất điện");
    assertThat(giveBack(admin, session, used.id(), usedAt, "Nhầm")).hasStatus(409);

    assertThat(usedAt(used)).isNotNull();
    assertThat(jdbc.sql("SELECT count(*) FROM ticket_returns").query(Integer.class).single())
        .isZero();
  }

  /** Nhân viên tự trả được vé thì một vé cho cả nhóm vào. */
  @Test
  void onlyAdminsCanGiveTicketsBack() {
    LoggedInUser staff = createUser("binh@example.com", "STAFF");
    Ticket ticket = buy(session, 1).getFirst();
    scanAs(staff, session, ticket.qrToken().toString());

    for (LoggedInUser person : List.of(staff, an)) {
      assertThat(giveBack(person, session, ticket.id(), usedAtOf(ticket), "Nhầm")).hasStatus(403);
      assertThat(mvc.get().uri(returnsPath(session)).with(user(person))).hasStatus(403);
    }
    assertThat(usedAt(ticket)).isNotNull();
    assertThat(mvc.get().uri(returnsPath(session)).with(user(admin)))
        .hasStatusOk()
        .bodyJson()
        .extractingPath("$.admitted[0].usedBy")
        .isEqualTo("binh@example.com");
  }

  private MvcTestResult giveBack(
      LoggedInUser user, long sessionId, long ticketId, String usedAt, String reason) {
    return mvc.post()
        .uri(returnsPath(sessionId))
        .with(user(user))
        .with(csrf())
        .contentType(MediaType.APPLICATION_JSON)
        .content(
            """
            {"ticketId": %d, "usedAt": "%s", "reason": "%s"}
            """
                .formatted(ticketId, usedAt, reason))
        .exchange();
  }

  /** Giờ vào, viết đúng như API trả về. */
  private String usedAtOf(Ticket ticket) {
    return jdbc.sql("SELECT used_at FROM tickets WHERE id = :id")
        .param("id", ticket.id())
        .query(OffsetDateTime.class)
        .single()
        .toInstant()
        .toString();
  }

  private static String returnsPath(long sessionId) {
    return "/api/admin/sessions/" + sessionId + "/returns";
  }

  private List<Ticket> buy(long sessionId, int count) {
    var seats =
        jdbc.sql(
                """
                SELECT seat_id FROM session_seats WHERE session_id = :id ORDER BY seat_id
                LIMIT :count
                """)
            .param("id", sessionId)
            .param("count", count)
            .query(Long.class)
            .list();
    Hold hold = holds.hold(sessionId, an.getId(), new HashSet<>(seats)).orElseThrow().myHold();
    var purchase =
        new Purchase(sessionId, hold.seatIds(), hold.total(), "k", SimulatedPayment.SUCCESS);
    return orders.buy(an.getId(), purchase).orElseThrow().tickets();
  }

  private Object usedAt(Ticket ticket) {
    return jdbc.sql("SELECT used_at FROM tickets WHERE id = :id")
        .param("id", ticket.id())
        .query()
        .singleRow()
        .get("used_at");
  }

  private String attendance(long sessionId) {
    var answer = mvc.get().uri(path(sessionId)).with(user(admin)).exchange();
    assertThat(answer).hasStatusOk();
    return new String(answer.getResponse().getContentAsByteArray());
  }

  private String resultOf(long sessionId, String code) {
    var answer = new String(scan(sessionId, code).getResponse().getContentAsByteArray());
    return answer.replaceAll("^\\{\"result\":\"(\\w+)\".*", "$1");
  }

  private MvcTestResult scan(long sessionId, String code) {
    return scanAs(admin, sessionId, code);
  }

  private MvcTestResult scanAs(LoggedInUser user, long sessionId, String code) {
    return post(user, sessionId, bodyOf(code));
  }

  private MvcTestResult post(LoggedInUser user, long sessionId, String body) {
    return mvc.post()
        .uri(path(sessionId))
        .with(user(user))
        .with(csrf())
        .contentType(MediaType.APPLICATION_JSON)
        .content(body)
        .exchange();
  }

  private static String path(long sessionId) {
    return "/api/admin/sessions/" + sessionId + "/check-ins";
  }

  private static String bodyOf(String code) {
    return "{\"code\": \"%s\"}".formatted(code);
  }

  private LoggedInUser createUser(String email, String role) {
    jdbc.sql("INSERT INTO users (email, password_hash, role) VALUES (:email, 'x', :role)")
        .param("email", email)
        .param("role", role)
        .update();
    return (LoggedInUser) accounts.loadUserByUsername(email);
  }
}
