package com.seatscape.order;

import static com.seatscape.CsrfPair.csrf;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.seatscape.TestDatabase;
import com.seatscape.account.LoggedInUser;
import com.seatscape.event.HoldRepository;
import com.seatscape.event.HoldRepository.Availability;
import com.seatscape.event.HoldRepository.Hold;
import com.seatscape.order.OrderRepository.OrderWithTickets;
import com.seatscape.order.OrderRepository.Ticket;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

/** Từng người một. Nhiều yêu cầu cùng lúc thì xem {@link OrderConcurrencyTest}. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class OrderApiIntegrationTest {

  @Autowired MockMvcTester mvc;
  @Autowired HoldRepository holds;
  @Autowired OrderRepository orders;
  @Autowired JdbcClient jdbc;
  @Autowired UserDetailsService accounts;

  private LoggedInUser an;
  private LoggedInUser binh;
  private LoggedInUser admin;
  private long session;
  private List<Long> seats;

  @BeforeEach
  void createUsers() {
    an = createUser("an@example.com", "USER");
    binh = createUser("binh@example.com", "USER");
    admin = createUser("admin@example.com", "ADMIN");
    session = jdbc.sql("SELECT min(id) FROM event_sessions").query(Long.class).single();
    seats =
        jdbc.sql("SELECT seat_id FROM session_seats WHERE session_id = :id ORDER BY seat_id")
            .param("id", session)
            .query(Long.class)
            .list();
  }

  @Test
  void payingTurnsTheHeldSeatsIntoTickets() {
    Hold hold = hold(an, seats.get(0), seats.get(1));

    var response = pay(an, hold, "k1", "SUCCESS");

    assertThat(response).hasStatusOk();
    var body = assertThat(response).bodyJson();
    body.extractingPath("$.order.status").isEqualTo("PAID");
    body.extractingPath("$.order.total").isEqualTo((int) hold.total());
    body.extractingPath("$.order.seats.length()").isEqualTo(2);
    body.extractingPath("$.tickets.length()").isEqualTo(2);
    Availability seen = seenBy(an);
    assertThat(seen.sold()).containsExactly(seats.get(0), seats.get(1));
    assertThat(seen.myHold()).isNull();

    OrderWithTickets order = onlyOrderOf(an);
    assertThat(order.tickets()).extracting(Ticket::seat).isEqualTo(order.order().seats());
    assertThat(order.tickets()).extracting(Ticket::qrToken).doesNotHaveDuplicates();
    assertThat(order.tickets().stream().mapToLong(Ticket::price).sum()).isEqualTo(hold.total());
  }

  @Test
  void sendingTheSameRequestAgainReturnsTheSameOrder() {
    Hold hold = hold(an, seats.get(0));
    var first = pay(an, hold, "k1", "SUCCESS");
    var second = pay(an, hold, "k1", "SUCCESS");

    assertThat(second).hasStatusOk().bodyText().isEqualTo(text(first));
    assertThat(orders.findByUser(an.getId())).hasSize(1);
    assertThat(ticketCount()).isEqualTo(1);

    // Kết quả cũ không đổi, dù suất đã ngừng bán hay lần này xin kết quả khác.
    startSession();
    var third = pay(an, hold, "k1", "DECLINED");
    assertThat(third).bodyJson().extractingPath("$.order.status").isEqualTo("PAID");
    assertThat(ticketCount()).isEqualTo(1);
  }

  @Test
  void aKeyBelongsToOneOrderOfOnePerson() {
    pay(an, hold(an, seats.get(0)), "k1", "SUCCESS");

    assertThat(pay(an, hold(an, seats.get(1)), "k1", "SUCCESS")).hasStatus(422);
    assertThat(pay(binh, hold(binh, seats.get(2)), "k1", "SUCCESS")).hasStatusOk();
    assertThat(orders.findByUser(an.getId())).hasSize(1);
    assertThat(seenBy(an).myHold()).isNotNull();
  }

  @Test
  void anExpiredHoldCannotBePaidFor() {
    Hold hold = hold(an, seats.get(0));
    jdbc.sql("UPDATE session_seats SET hold_expires_at = now() WHERE held_by = :id")
        .param("id", an.getId())
        .update();

    assertThat(pay(an, hold, "k1", "SUCCESS")).hasStatus(409);

    assertThat(orders.findByUser(an.getId())).isEmpty();
    assertThat(seenBy(an).sold()).isEmpty();
  }

  @Test
  void onlyExactlyWhatTheBuyerSeesCanBePaidFor() {
    Hold ofBinh = hold(binh, seats.get(5));
    Hold hold = hold(an, seats.get(0), seats.get(1));
    long total = hold.total();

    for (Hold wrong :
        List.of(
            ofBinh,
            new Hold(List.of(seats.get(0)), total, 0),
            new Hold(List.of(seats.get(0), seats.get(1), seats.get(5)), total, 0),
            new Hold(hold.seatIds(), total - 1, 0))) {
      assertThat(pay(an, wrong, "k1", "SUCCESS")).hasStatus(409);
    }

    assertThat(orders.findNewestForAdmin()).isEmpty();
    // Thứ tự ghế gửi lên thì không quan trọng.
    assertThat(pay(an, new Hold(hold.seatIds().reversed(), total, 0), "k1", "SUCCESS"))
        .hasStatusOk();
  }

  @Test
  void aDeclinedPaymentKeepsTheSeatsForAnotherTry() {
    Hold hold = hold(an, seats.get(0));

    var declined = pay(an, hold, "k1", "DECLINED");

    assertThat(declined).hasStatusOk();
    assertThat(declined).bodyJson().extractingPath("$.order.status").isEqualTo("FAILED");
    assertThat(declined).bodyJson().extractingPath("$.tickets.length()").isEqualTo(0);
    assertThat(seenBy(an).myHold().seatIds()).containsExactly(seats.get(0));

    assertThat(pay(an, hold, "k2", "SUCCESS"))
        .bodyJson()
        .extractingPath("$.order.status")
        .isEqualTo("PAID");
    assertThat(orders.findByUser(an.getId())).hasSize(2);
  }

  @Test
  void failedPaymentsOfOneSessionShareOneOrder() {
    Hold hold = hold(an, seats.get(0), seats.get(1));
    var first = pay(an, hold, "k1", "DECLINED");
    var second = pay(an, hold, "k2", "DECLINED");
    // Gửi lại lần trước cũng không tạo thêm đơn.
    assertThat(pay(an, hold, "k1", "DECLINED")).hasStatusOk();
    pay(binh, hold(binh, seats.get(5)), "k1", "DECLINED");
    var last = pay(an, hold(an, seats.get(2)), "k3", "TIMED_OUT");

    var order = onlyOrderOf(an).order();
    assertThat(order.status()).isEqualTo("EXPIRED");
    assertThat(order.seats()).hasSize(1);
    for (var response : List.of(first, second, last)) {
      assertThat(response).bodyJson().extractingPath("$.order.id").isEqualTo((int) order.id());
    }
    assertThat(onlyOrderOf(binh).order().status()).isEqualTo("FAILED");

    // Đơn đã trả tiền thì không bao giờ bị ghi đè.
    Hold bought = hold(an, seats.get(3));
    pay(an, bought, "k4", "SUCCESS");
    pay(an, hold(an, seats.get(4)), "k5", "DECLINED");
    assertThat(orders.findByUser(an.getId()))
        .extracting(OrderRepository.Order::status)
        .containsExactlyInAnyOrder("PAID", "FAILED");
    assertThat(pay(an, bought, "k4", "SUCCESS"))
        .bodyJson()
        .extractingPath("$.tickets.length()")
        .isEqualTo(1);
  }

  @Test
  void failedPaymentsOfDifferentSessionsAreSeparate() {
    long other = jdbc.sql("SELECT max(id) FROM event_sessions").query(Long.class).single();
    long seat =
        jdbc.sql("SELECT min(seat_id) FROM session_seats WHERE session_id = :id")
            .param("id", other)
            .query(Long.class)
            .single();
    pay(an, hold(an, seats.get(0)), "k1", "DECLINED");

    Hold hold = holds.hold(other, an.getId(), Set.of(seat)).orElseThrow().myHold();
    assertThat(post(an, bodyOf(other, hold, "k2", "DECLINED"))).hasStatusOk();

    assertThat(orders.findByUser(an.getId())).hasSize(2);
  }

  @Test
  void aPaymentThatTimesOutFreesTheSeats() {
    var response = pay(an, hold(an, seats.get(0)), "k1", "TIMED_OUT");

    assertThat(response).bodyJson().extractingPath("$.order.status").isEqualTo("EXPIRED");
    assertThat(response).bodyJson().extractingPath("$.tickets.length()").isEqualTo(0);
    assertThat(seenBy(an).myHold()).isNull();
    assertThat(hold(binh, seats.get(0))).isNotNull();
  }

  @Test
  void aSessionThatHasStartedCannotBePaidFor() {
    Hold hold = hold(an, seats.get(0));
    startSession();

    assertThat(pay(an, hold, "k1", "SUCCESS")).hasStatus(410);
    assertThat(orders.findByUser(an.getId())).isEmpty();
  }

  @Test
  void everyoneSeesOnlyTheirOwnOrdersAndTickets() {
    pay(an, hold(an, seats.get(0)), "k", "SUCCESS");
    pay(binh, hold(binh, seats.get(1)), "k", "SUCCESS");

    var mine = get("/api/orders/me", an);
    assertThat(mine).bodyJson().extractingPath("$.length()").isEqualTo(1);
    assertThat(mine).bodyJson().extractingPath("$[0].email").isEqualTo("an@example.com");

    String path = "/api/orders/" + onlyOrderOf(an).order().id();
    assertThat(get(path, an)).hasStatusOk().bodyText().contains("qrToken");
    assertThat(get(path, binh)).hasStatus(404);
    // Quản trị xem đơn qua API riêng, không đi đường của người mua.
    assertThat(get(path, admin)).hasStatus(404);
  }

  @Test
  void adminsSeeAllOrdersButNoQrCodes() {
    pay(an, hold(an, seats.get(0)), "k", "SUCCESS");
    pay(binh, hold(binh, seats.get(1)), "k", "SUCCESS");

    var all = get("/api/admin/orders", admin);
    assertThat(all).bodyJson().extractingPath("$.length()").isEqualTo(2);
    assertThat(text(all)).doesNotContain(onlyOrderOf(an).tickets().getFirst().qrToken().toString());
    assertThat(get("/api/admin/orders", an)).hasStatus(403);
  }

  @Test
  void guestsCanNeitherBuyNorSeeOrders() {
    Hold hold = hold(an, seats.get(0));
    assertThat(
            mvc.post()
                .uri("/api/orders")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(bodyOf(session, hold, "k", "SUCCESS")))
        .hasStatus(401);
    assertThat(mvc.get().uri("/api/orders/me")).hasStatus(401);
    assertThat(mvc.get().uri("/api/orders/1")).hasStatus(401);
  }

  @Test
  void rejectsBadRequests() {
    Hold hold = hold(an, seats.get(0));
    String good = bodyOf(session, hold, "k", "SUCCESS");

    for (String bad :
        List.of(
            "{}",
            good.replace("\"SUCCESS\"", "\"FREE\""),
            good.replace("\"SUCCESS\"", "null"),
            good.replace("\"k\"", "\"\""),
            good.replace("\"k\"", "\"a\\u0000b\""),
            good.replace("\"k\"", "\"%s\"".formatted("k".repeat(65))),
            good.replaceAll("\\[.*]", "[]"),
            good.replaceAll("\\[.*]", "[null]"))) {
      assertThat(post(an, bad)).as(bad).hasStatus(400);
    }
    assertThat(post(an, bodyOf(0, hold, "k", "SUCCESS"))).hasStatus(404);
    assertThat(orders.findByUser(an.getId())).isEmpty();
  }

  /** Dù code có lỗi thì database vẫn phải chặn. */
  @Test
  void theDatabaseAllowsOnlyOneValidTicketPerSeat() {
    pay(an, hold(an, seats.get(0)), "k", "SUCCESS");
    jdbc.sql("UPDATE tickets SET status = 'CANCELLED', cancelled_at = now(), cancelled_by = :id")
        .param("id", an.getId())
        .update();
    String copy =
        """
        INSERT INTO tickets (order_id, session_id, seat_id, price)
        SELECT order_id, session_id, seat_id, price FROM session_seats WHERE status = 'SOLD'
        """;
    jdbc.sql(copy).update();

    assertThatThrownBy(() -> jdbc.sql(copy).update())
        .isInstanceOf(DuplicateKeyException.class)
        .hasMessageContaining("tickets_one_valid_per_seat_idx");
  }

  private Hold hold(LoggedInUser user, Long... seatIds) {
    return holds.hold(session, user.getId(), Set.of(seatIds)).orElseThrow().myHold();
  }

  private Availability seenBy(LoggedInUser user) {
    return holds.findAvailability(session, user.getId()).orElseThrow();
  }

  private OrderWithTickets onlyOrderOf(LoggedInUser user) {
    List<OrderRepository.Order> mine = orders.findByUser(user.getId());
    assertThat(mine).hasSize(1);
    return orders.findByIdAndUser(mine.getFirst().id(), user.getId()).orElseThrow();
  }

  private int ticketCount() {
    return jdbc.sql("SELECT count(*) FROM tickets").query(Integer.class).single();
  }

  private void startSession() {
    jdbc.sql("UPDATE event_sessions SET starts_at = now() - interval '1 minute' WHERE id = :id")
        .param("id", session)
        .update();
  }

  private MvcTestResult pay(LoggedInUser user, Hold hold, String key, String payment) {
    return post(user, bodyOf(session, hold, key, payment));
  }

  static String bodyOf(long session, Hold hold, String key, String payment) {
    return """
    {"sessionId": %d, "seatIds": %s, "total": %d, "idempotencyKey": "%s", "simulatedPayment": "%s"}
    """
        .formatted(session, hold.seatIds(), hold.total(), key, payment);
  }

  private MvcTestResult post(LoggedInUser user, String body) {
    return mvc.post()
        .uri("/api/orders")
        .with(user(user))
        .with(csrf())
        .contentType(MediaType.APPLICATION_JSON)
        .content(body)
        .exchange();
  }

  private MvcTestResult get(String path, LoggedInUser user) {
    return mvc.get().uri(path).with(user(user)).exchange();
  }

  private static String text(MvcTestResult result) {
    return new String(result.getResponse().getContentAsByteArray(), StandardCharsets.UTF_8);
  }

  private LoggedInUser createUser(String email, String role) {
    jdbc.sql("INSERT INTO users (email, password_hash, role) VALUES (:email, 'x', :role)")
        .param("email", email)
        .param("role", role)
        .update();
    return (LoggedInUser) accounts.loadUserByUsername(email);
  }
}
