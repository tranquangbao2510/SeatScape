package com.seatscape.order;

import static com.seatscape.CsrfPair.csrf;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.jayway.jsonpath.JsonPath;
import com.seatscape.TestDatabase;
import com.seatscape.account.LoggedInUser;
import com.seatscape.event.HoldRepository;
import com.seatscape.event.HoldRepository.Availability;
import com.seatscape.event.HoldRepository.Hold;
import com.seatscape.order.CheckInService.Result;
import com.seatscape.order.DiscountRepository.Kind;
import com.seatscape.order.OrderRepository.CancelledTicket;
import com.seatscape.order.OrderRepository.OrderWithTickets;
import com.seatscape.order.OrderRepository.Ticket;
import com.seatscape.order.OrderService.Purchase;
import com.seatscape.order.OrderService.SimulatedPayment;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

/** Từng người một. Nhiều yêu cầu cùng lúc thì xem {@link CancellationConcurrencyTest}. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class CancellationApiIntegrationTest {

  @Autowired MockMvcTester mvc;
  @Autowired HoldRepository holds;
  @Autowired OrderService service;
  @Autowired OrderRepository orders;
  @Autowired DiscountRepository codes;
  @Autowired CheckInService checkIns;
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
    startsIn("3 days");
    seats =
        jdbc.sql("SELECT seat_id FROM session_seats WHERE session_id = :id ORDER BY seat_id")
            .param("id", session)
            .query(Long.class)
            .list();
  }

  @Test
  void cancellingOneTicketRefundsExactlyWhatItCostAndFreesItsSeat() {
    setPrice(seats.get(0), 100_001);
    setPrice(seats.get(1), 77_777);
    codes.create("TET15", Kind.PERCENT, 15, LocalDate.now().plusDays(2), 5);
    OrderWithTickets bought = buy(an, "tet15", 0, 1);
    Ticket first = bought.tickets().getFirst();
    Ticket second = bought.tickets().getLast();
    assertThat(bought.canCancel()).isTrue();

    var answer = cancel(an, bought, first);

    assertThat(answer).hasStatusOk();
    OrderWithTickets left = orderOf(an, bought);
    assertThat(left.order().status()).isEqualTo("PAID");
    assertThat(left.order().total()).isEqualTo(bought.order().total());
    assertThat(left.order().refunded()).isEqualTo(first.price() - first.discount());
    assertThat(left.order().seats()).containsExactly(second.seat());
    assertThat(left.tickets()).containsExactly(second);
    assertThat(left.cancelledTickets())
        .singleElement()
        .satisfies(ticket -> {
          assertThat(ticket.id()).isEqualTo(first.id());
          assertThat(ticket.refund()).isEqualTo(first.price() - first.discount());
        });
    // Mã QR của vé đã huỷ không còn được gửi đi nữa.
    assertThat(text(answer)).doesNotContain(first.qrToken().toString());
    assertThat(seenBy(binh).sold()).containsExactly(seats.get(1));
    // Còn vé dùng mã thì mã vẫn coi là đã dùng.
    assertThat(codes.find("TET15").orElseThrow().used()).isEqualTo(1);

    assertThat(cancel(an, bought, second)).hasStatusOk();
    OrderWithTickets none = orderOf(an, bought);
    assertThat(none.order().status()).isEqualTo("CANCELLED");
    assertThat(none.order().refunded()).isEqualTo(bought.order().total());
    assertThat(none.order().seats()).containsExactly(first.seat(), second.seat());
    assertThat(none.tickets()).isEmpty();
  }

  @Test
  void aFullyCancelledOrderGivesTheDiscountCodeBack() {
    codes.create("MOTLUOT", Kind.PERCENT, 10, LocalDate.now().plusDays(2), 1);
    OrderWithTickets bought = buy(an, "MOTLUOT", 0, 1);

    assertThat(cancelAll(an, bought)).hasStatusOk();

    assertThat(codes.find("MOTLUOT").orElseThrow().used()).isZero();
    assertThat(buy(an, "MOTLUOT", 0).order().discountCode()).isEqualTo("MOTLUOT");
    assertThat(codes.find("MOTLUOT").orElseThrow().used()).isEqualTo(1);
  }

  @Test
  void cancellingTwiceRefundsOnce() {
    OrderWithTickets bought = buy(an, null, 0, 1);
    Ticket first = bought.tickets().getFirst();
    String answer = text(cancel(an, bought, first));

    var again = cancel(an, bought, first);

    assertThat(again).hasStatusOk().bodyText().isEqualTo(answer);
    // Quá hạn rồi mới gửi lại thì vẫn chỉ là nhắc lại chuyện đã xong.
    startsIn("1 hour");
    assertThat(cancel(an, bought, first)).hasStatusOk();
    assertThat(orderOf(an, bought).order().refunded()).isEqualTo(first.price() - first.discount());
  }

  @Test
  void aCancelledSeatIsSoldAgainWithItsOwnTicket() {
    OrderWithTickets old = buy(an, null, 0);
    cancelAll(an, old);
    setPrice(seats.get(0), 55_000);

    OrderWithTickets resold = buy(binh, null, 0);

    Ticket ticket = resold.tickets().getFirst();
    assertThat(ticket.price()).isEqualTo(55_000);
    assertThat(ticket.qrToken()).isNotEqualTo(old.tickets().getFirst().qrToken());
    assertThat(scan(old.tickets().getFirst())).isEqualTo(Result.CANCELLED);
    assertThat(scan(ticket)).isEqualTo(Result.ADMITTED);
    // Bấm huỷ lần nữa ở đơn cũ thì không đụng tới người vừa mua ghế đó.
    assertThat(cancelAll(an, old)).hasStatusOk();
    assertThat(orderOf(binh, resold).tickets()).hasSize(1);
    assertThat(seenBy(an).sold()).containsExactly(seats.get(0));
  }

  @Test
  void aUsedTicketKeepsTheWholeGroupFromBeingCancelled() {
    OrderWithTickets bought = buy(an, null, 0, 1);
    assertThat(scan(bought.tickets().getFirst())).isEqualTo(Result.ADMITTED);

    assertRefused(cancelAll(an, bought), "USED");

    assertThat(orderOf(an, bought).tickets()).hasSize(2);
    assertThat(cancel(an, bought, bought.tickets().getLast())).hasStatusOk();
  }

  @Test
  void theLastTwoHoursAreTooLate() {
    OrderWithTickets bought = buy(an, null, 0);
    startsIn("121 minutes");
    assertThat(orderOf(an, bought).canCancel()).isTrue();

    for (String time : List.of("119 minutes", "-5 minutes")) {
      startsIn(time);
      OrderWithTickets now = orderOf(an, bought);
      assertThat(now.canCancel()).isFalse();
      assertThat(now.cancelBy()).isEqualTo(now.order().startsAt().minus(2, ChronoUnit.HOURS));
      assertRefused(cancelAll(an, bought), "TOO_LATE");
    }
    assertThat(orderOf(an, bought).tickets()).hasSize(1);
    assertThat(seenBy(an).sold()).containsExactly(seats.get(0));
  }

  @Test
  void nobodyCancelsTicketsOfSomeoneElse() {
    OrderWithTickets ofAn = buy(an, null, 0);
    OrderWithTickets ofBinh = buy(binh, null, 1);

    assertThat(cancelAll(binh, ofAn)).hasStatus(404);
    assertThat(cancelAll(admin, ofAn)).hasStatus(404);
    assertThat(cancel(binh, ofBinh, ofAn.tickets().getFirst())).hasStatus(400);
    assertThat(mvc.post().uri(path(ofAn)).with(csrf())).hasStatus(401);
    for (String bad : List.of("{}", "{\"ticketIds\": []}", "{\"ticketIds\": [null]}")) {
      assertThat(post(an, path(ofAn), bad)).as(bad).hasStatus(400);
    }
    assertThat(orderOf(an, ofAn).tickets()).hasSize(1);
  }

  @Test
  void cancellingASessionRefundsEveryTicketExactlyOnce() {
    codes.create("TET15", Kind.PERCENT, 15, LocalDate.now().plusDays(2), 5);
    OrderWithTickets ofAn = buy(an, "TET15", 0, 1);
    OrderWithTickets ofBinh = buy(binh, "TET15", 2);
    cancel(an, ofAn, ofAn.tickets().getFirst());
    long alreadyBack = orderOf(an, ofAn).order().refunded();
    // Khách đã vào cửa mà suất không diễn thì cũng được hoàn.
    scan(ofBinh.tickets().getFirst());

    var answer = cancelSession(admin, "Ca sĩ bị ốm");

    assertThat(answer).hasStatusOk();
    long expected = ofAn.order().total() - alreadyBack + ofBinh.order().total();
    assertThat(text(answer))
        .isEqualTo("{\"orders\":2,\"tickets\":2,\"refunded\":%d}".formatted(expected));
    for (var order : List.of(orderOf(an, ofAn), orderOf(binh, ofBinh))) {
      assertThat(order.order().status()).isEqualTo("CANCELLED");
      assertThat(order.order().refunded()).isEqualTo(order.order().total());
      assertThat(order.order().cancelReason()).isEqualTo("Ca sĩ bị ốm");
      assertThat(order.tickets()).isEmpty();
      assertThat(order.canCancel()).isFalse();
      assertThat(order.cancelledTickets().stream().mapToLong(CancelledTicket::refund).sum())
          .isEqualTo(order.order().total());
    }
    assertThat(codes.find("TET15").orElseThrow().used()).isZero();
    assertThat(scan(ofAn.tickets().getLast())).isEqualTo(Result.CANCELLED);

    assertThat(cancelSession(admin, "Lần nữa")).hasStatus(409);
    assertThat(cancelAll(an, ofAn)).hasStatusOk();
    assertThat(orderOf(an, ofAn).order().refunded()).isEqualTo(ofAn.order().total());
  }

  @Test
  void whoCancelledTheirOwnOrderIsNotToldThatTheSessionWasTheReason() {
    OrderWithTickets bought = buy(an, null, 0, 1);
    cancelAll(an, bought);
    assertThat(cancelSession(admin, "Mưa bão")).hasStatusOk();

    assertThat(orderOf(an, bought).order().status()).isEqualTo("CANCELLED");
    assertThat(orderOf(an, bought).order().cancelReason()).isNull();
  }

  @Test
  void whoeverIsHoldingOrQueueingLearnsThatTheSessionIsCancelled() {
    int before = seenBy(an).sessionRevision();
    Hold hold = holds.hold(session, an.getId(), Set.of(seats.get(0))).orElseThrow().myHold();
    jdbc.sql("UPDATE event_sessions SET max_inside = 1 WHERE id = :id")
        .param("id", session)
        .update();
    assertThat(post(binh, "/api/sessions/%d/queue".formatted(session), ""))
        .bodyJson()
        .extractingPath("$.inside")
        .isEqualTo(false);

    assertThat(cancelSession(admin, "Mưa bão")).hasStatusOk();

    Availability seen = seenBy(an);
    assertThat(seen.isCancelled()).isTrue();
    assertThat(seen.myHold()).isNull();
    assertThat(seen.sessionRevision()).isGreaterThan(before);
    assertThat(
            post(an, "/api/orders", OrderApiIntegrationTest.bodyOf(session, hold, "k", "SUCCESS")))
        .hasStatus(410);
    // Người đang xếp hàng thì được cho vào, và vào là thấy suất đã huỷ.
    assertThat(post(binh, "/api/sessions/%d/queue".formatted(session), ""))
        .bodyJson()
        .extractingPath("$.inside")
        .isEqualTo(true);
    assertThat(mvc.get().uri("/api/sessions/" + session))
        .bodyJson()
        .extractingPath("$.cancelReason")
        .isEqualTo("Mưa bão");
  }

  @Test
  void onlyAdminsCancelUpcomingSessionsAndMustSayWhy() {
    for (LoggedInUser person : List.of(an, createUser("staff@example.com", "STAFF"))) {
      assertThat(cancelSession(person, "Lén")).hasStatus(403);
    }
    for (String bad : List.of("", "  ", "x".repeat(201), "a\\u0000b")) {
      assertThat(cancelSession(admin, bad)).as(bad).hasStatus(400);
    }
    assertThat(post(admin, "/api/admin/sessions/0/cancellation", "{\"reason\": \"Lạc\"}"))
        .hasStatus(404);
    startsIn("-1 minute");
    assertThat(cancelSession(admin, "Muộn rồi")).hasStatus(409);
  }

  @Test
  void statisticsSubtractRefunds() {
    codes.create("GIAM10K", Kind.AMOUNT, 10_000, LocalDate.now().plusDays(2), 5);
    OrderWithTickets bought = buy(an, "GIAM10K", 0, 1);
    Ticket gone = bought.tickets().getFirst();
    long refund = gone.price() - gone.discount();
    long kept = bought.order().total() - refund;
    cancel(an, bought, gone);

    String stats = stats();
    assertThat(sum(stats, "$.sessions[*].revenue")).isEqualTo(kept);
    assertThat(sum(stats, "$.sections[*].revenue")).isEqualTo(kept);
    assertThat(sum(stats, "$.days[*].revenue")).isEqualTo(kept);
    assertThat(sum(stats, "$.days[*].sold")).isEqualTo(1);
    assertThat(sum(stats, "$.refunds.tickets")).isEqualTo(1);
    assertThat(sum(stats, "$.refunds.amount")).isEqualTo(refund);

    cancelSession(admin, "Mất điện");
    String after = stats();
    assertThat(sum(after, "$.sessions[*].revenue")).isZero();
    assertThat(sum(after, "$.days[*].revenue")).isZero();
    assertThat(sum(after, "$.refunds.tickets")).isEqualTo(2);
    assertThat(sum(after, "$.refunds.amount")).isEqualTo(bought.order().total());
  }

  /** Dù code có lỗi thì database vẫn phải chặn. */
  @Test
  void theDatabaseKeepsTheSeatOfAValidTicket() {
    buy(an, null, 0);
    jdbc.sql("SAVEPOINT before").update();
    assertThatThrownBy(() ->
            jdbc.sql("DELETE FROM session_seats WHERE session_id = :id AND seat_id = :seat")
                .param("id", session)
                .param("seat", seats.get(0))
                .update())
        .isInstanceOf(DataIntegrityViolationException.class);
    jdbc.sql("ROLLBACK TO before").update();
    assertThatThrownBy(() -> jdbc.sql("UPDATE tickets SET status = 'CANCELLED'").update())
        .isInstanceOf(DataIntegrityViolationException.class)
        .hasMessageContaining("tickets_cancelled_by_someone");
  }

  private void startsIn(String time) {
    jdbc.sql(
            """
            UPDATE event_sessions SET starts_at = statement_timestamp() + :time::interval
            WHERE id = :id
            """)
        .param("time", time)
        .param("id", session)
        .update();
  }

  private OrderWithTickets buy(LoggedInUser user, String code, int... indexes) {
    Set<Long> wanted = Arrays.stream(indexes).mapToObj(seats::get).collect(Collectors.toSet());
    Hold hold = holds.hold(session, user.getId(), wanted).orElseThrow().myHold();
    long discount =
        code == null
            ? 0
            : codes.find(DiscountService.normalize(code)).orElseThrow().discountOf(hold.total());
    var purchase =
        new Purchase(
            session,
            hold.seatIds(),
            hold.total() - discount,
            UUID.randomUUID().toString(),
            SimulatedPayment.SUCCESS,
            code);
    return service.buy(user.getId(), purchase).orElseThrow();
  }

  private OrderWithTickets orderOf(LoggedInUser user, OrderWithTickets order) {
    return orders.findByIdAndUser(order.order().id(), user.getId()).orElseThrow();
  }

  private Availability seenBy(LoggedInUser user) {
    return holds.findAvailability(session, user.getId()).orElseThrow();
  }

  private Result scan(Ticket ticket) {
    return checkIns
        .checkIn(session, ticket.qrToken().toString(), admin.getId())
        .orElseThrow()
        .result();
  }

  private void setPrice(long seat, long price) {
    jdbc.sql(
            "UPDATE session_seats SET list_price = :price WHERE session_id = :id AND seat_id = :seat")
        .param("price", price)
        .param("id", session)
        .param("seat", seat)
        .update();
  }

  private MvcTestResult cancelAll(LoggedInUser user, OrderWithTickets order) {
    return cancel(user, order, order.tickets().toArray(Ticket[]::new));
  }

  private MvcTestResult cancel(LoggedInUser user, OrderWithTickets order, Ticket... tickets) {
    String ids =
        List.of(tickets).stream()
            .map(ticket -> String.valueOf(ticket.id()))
            .collect(Collectors.joining(","));
    return post(user, path(order), "{\"ticketIds\": [%s]}".formatted(ids));
  }

  private static String path(OrderWithTickets order) {
    return "/api/orders/%d/cancellations".formatted(order.order().id());
  }

  private MvcTestResult cancelSession(LoggedInUser user, String reason) {
    return post(
        user,
        "/api/admin/sessions/%d/cancellation".formatted(session),
        "{\"reason\": \"%s\"}".formatted(reason));
  }

  private MvcTestResult post(LoggedInUser user, String path, String body) {
    return mvc.post()
        .uri(path)
        .with(user(user))
        .with(csrf())
        .contentType(MediaType.APPLICATION_JSON)
        .content(body)
        .exchange();
  }

  private String stats() {
    return text(mvc.get().uri("/api/admin/stats").with(user(admin)).exchange());
  }

  private static long sum(String json, String path) {
    Object found = JsonPath.read(json, path);
    return found instanceof List<?> many
        ? many.stream().mapToLong(it -> ((Number) it).longValue()).sum()
        : ((Number) found).longValue();
  }

  private static void assertRefused(MvcTestResult answer, String reason) {
    assertThat(answer).hasStatus(409).bodyJson().extractingPath("$.reason").isEqualTo(reason);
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
