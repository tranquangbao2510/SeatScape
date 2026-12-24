package com.seatscape.order;

import static com.seatscape.CsrfPair.csrf;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.seatscape.TestDatabase;
import com.seatscape.account.LoggedInUser;
import com.seatscape.event.HoldRepository;
import com.seatscape.event.HoldRepository.Hold;
import com.seatscape.order.DiscountRepository.Kind;
import com.seatscape.order.OrderRepository.OrderWithTickets;
import com.seatscape.order.OrderRepository.Ticket;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

/** Từng người một. Nhiều người dùng một mã cùng lúc thì xem {@link DiscountConcurrencyTest}. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class DiscountApiIntegrationTest {

  private static final LocalDate TODAY = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));

  @Autowired MockMvcTester mvc;
  @Autowired HoldRepository holds;
  @Autowired OrderRepository orders;
  @Autowired DiscountRepository codes;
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
  void aPercentageIsTakenOffAndSplitOverTheTickets() {
    // Giá lẻ để phần giảm của từng vé không chia chẵn được.
    setPrice(seats.get(0), 100_001);
    setPrice(seats.get(1), 77_777);
    setPrice(seats.get(2), 50_003);
    codes.create("TET15", Kind.PERCENT, 15, TODAY, 5);
    Hold hold = hold(an, seats.get(0), seats.get(1), seats.get(2));
    assertThat(hold.total()).isEqualTo(227_781);

    var offer = offer(an, " tet15 ");
    assertThat(offer).hasStatusOk();
    assertThat(offer).bodyJson().extractingPath("$.code").isEqualTo("TET15");
    assertThat(offer).bodyJson().extractingPath("$.discount").isEqualTo(34_167);
    assertThat(offer).bodyJson().extractingPath("$.total").isEqualTo(193_614);
    assertThat(used("TET15")).isZero();

    var paid = pay(an, hold, 193_614, "tet15", "k", "SUCCESS");
    assertThat(paid).hasStatusOk();
    assertThat(paid).bodyJson().extractingPath("$.order.originalTotal").isEqualTo(227_781);
    assertThat(paid).bodyJson().extractingPath("$.order.discount").isEqualTo(34_167);
    assertThat(paid).bodyJson().extractingPath("$.order.discountCode").isEqualTo("TET15");
    assertThat(paid).bodyJson().extractingPath("$.order.total").isEqualTo(193_614);
    assertThat(used("TET15")).isEqualTo(1);

    List<Ticket> tickets = onlyOrderOf(an).tickets();
    assertThat(tickets).extracting(Ticket::price).containsExactly(100_001L, 77_777L, 50_003L);
    assertThat(tickets.stream().mapToLong(Ticket::discount).sum()).isEqualTo(34_167);
    for (Ticket ticket : tickets) {
      assertThat(ticket.discount())
          .isBetween(ticket.price() * 15 / 100, ticket.price() * 15 / 100 + 1);
    }
  }

  @Test
  void anAmountNeverTakesOffMoreThanThePrice() {
    codes.create("BOT20K", Kind.AMOUNT, 20_000, TODAY, 5);
    codes.create("TANGVE", Kind.AMOUNT, 100_000_000, TODAY, 5);

    Hold cheap = hold(an, seats.get(0), seats.get(1));
    assertThat(pay(an, cheap, cheap.total() - 20_000, "BOT20K", "k1", "SUCCESS")).hasStatusOk();
    Hold free = hold(binh, seats.get(2), seats.get(3));
    assertThat(pay(binh, free, 0, "TANGVE", "k1", "SUCCESS")).hasStatusOk();

    var order = onlyOrderOf(binh);
    assertThat(order.order().originalTotal()).isEqualTo(free.total());
    assertThat(order.order().discount()).isEqualTo(free.total());
    assertThat(order.order().total()).isZero();
    assertThat(order.tickets()).allMatch(ticket -> ticket.discount() == ticket.price());
  }

  @Test
  void freeSeatsCanBeBoughtWithACode() {
    setPrice(seats.get(0), 0);
    codes.create("TET15", Kind.PERCENT, 15, TODAY, 5);

    assertThat(pay(an, hold(an, seats.get(0)), 0, "TET15", "k", "SUCCESS")).hasStatusOk();
    assertThat(onlyOrderOf(an).tickets()).extracting(Ticket::discount).containsExactly(0L);
  }

  /** Backend tự tính tiền, không tin con số trang web gửi lên. */
  @Test
  void theBuyerCannotChooseTheDiscount() {
    codes.create("GIAM10", Kind.PERCENT, 10, TODAY, 5);
    Hold hold = hold(an, seats.get(0));

    assertThat(pay(an, hold, hold.total() / 2, "GIAM10", "k", "SUCCESS")).hasStatus(409);
    assertThat(pay(an, hold, hold.total(), "GIAM10", "k", "SUCCESS")).hasStatus(409);
    assertThat(pay(an, hold, hold.total() * 9 / 10, null, "k", "SUCCESS")).hasStatus(409);
    assertThat(orders.findByUser(an.getId())).isEmpty();
    assertThat(used("GIAM10")).isZero();
  }

  @Test
  void aRefusedCodeSaysWhyAndKeepsTheSeats() {
    codes.create("HOMQUA", Kind.PERCENT, 10, TODAY.minusDays(1), 5);
    codes.create("DANGUNG", Kind.PERCENT, 10, TODAY, 5);
    codes.setStopped(codes.find("DANGUNG").orElseThrow().id(), true);
    codes.create("MOTLUOT", Kind.PERCENT, 10, TODAY, 1);
    Hold ofBinh = hold(binh, seats.get(5));
    assertThat(pay(binh, ofBinh, ofBinh.total() * 9 / 10, "MOTLUOT", "k", "SUCCESS")).hasStatusOk();
    hold(binh, seats.get(6));
    assertRefused(offer(binh, "MOTLUOT"), "ALREADY_USED");

    Hold hold = hold(an, seats.get(0));
    String[][] refused = {
      {"KHONGCO", "UNKNOWN"},
      {"", "UNKNOWN"},
      {"HOMQUA", "EXPIRED"},
      {"DANGUNG", "STOPPED"},
      {"MOTLUOT", "USED_UP"}
    };
    for (String[] code : refused) {
      assertRefused(offer(an, code[0]), code[1]);
      assertRefused(pay(an, hold, hold.total() * 9 / 10, code[0], "k", "SUCCESS"), code[1]);
    }
    assertThat(orders.findByUser(an.getId())).isEmpty();
    assertThat(pay(an, hold, hold.total(), null, "k", "SUCCESS")).hasStatusOk();
    assertThat(onlyOrderOf(an).order().discountCode()).isNull();
    assertThat(onlyOrderOf(an).order().discount()).isZero();
  }

  @Test
  void onlyAPaidOrderCountsAsAUse() {
    codes.create("GIAM10", Kind.PERCENT, 10, TODAY, 1);
    Hold hold = hold(an, seats.get(0));
    long total = hold.total() - hold.total() / 10;

    assertThat(pay(an, hold, total, "GIAM10", "k1", "DECLINED")).hasStatusOk();
    assertThat(onlyOrderOf(an).order().discountCode()).isEqualTo("GIAM10");
    assertThat(used("GIAM10")).isZero();

    assertThat(pay(an, hold, total, "GIAM10", "k2", "SUCCESS")).hasStatusOk();
    // Gửi lại đúng yêu cầu đó, lúc mã đã hết lượt, thì vẫn nhận lại đơn đã mua.
    assertThat(pay(an, hold, total, "GIAM10", "k2", "SUCCESS"))
        .bodyJson()
        .extractingPath("$.order.status")
        .isEqualTo("PAID");
    assertThat(used("GIAM10")).isEqualTo(1);
  }

  /** Đơn hỏng bị ghi đè thì cả phần giảm cũng phải theo lần sau. */
  @Test
  void aLaterFailureWithoutACodeForgetsTheDiscount() {
    codes.create("GIAM10", Kind.PERCENT, 10, TODAY, 1);
    Hold hold = hold(an, seats.get(0));
    pay(an, hold, hold.total() - hold.total() / 10, "GIAM10", "k1", "DECLINED");
    pay(an, hold, hold.total(), null, "k2", "DECLINED");

    var order = onlyOrderOf(an).order();
    assertThat(order.discountCode()).isNull();
    assertThat(order.originalTotal()).isEqualTo(order.total()).isEqualTo(hold.total());
  }

  @Test
  void adminsSeeTheMoneyThatWasReallyPaid() {
    codes.create("NUAGIA", Kind.PERCENT, 50, TODAY, 5);
    Hold hold = hold(an, seats.get(0), seats.get(1));
    long paid = hold.total() - hold.total() / 2;
    pay(an, hold, paid, "NUAGIA", "k", "SUCCESS");

    String revenue = "$[?(@.id == %d)].revenue".formatted(session);
    assertThat(get("/api/admin/sessions", admin))
        .bodyJson()
        .extractingPath(revenue)
        .asArray()
        .containsExactly((int) paid);
    var stats = get("/api/admin/stats", admin);
    assertThat(stats)
        .bodyJson()
        .extractingPath("$.sessions" + revenue.substring(1))
        .asArray()
        .containsExactly((int) paid);
    assertThat(stats)
        .bodyJson()
        .extractingPath("$.sections[?(@.revenue > 0)].revenue")
        .asArray()
        .containsExactly((int) paid);
    assertThat(stats).bodyJson().extractingPath("$.days[29].revenue").isEqualTo((int) paid);
    assertThat(get("/api/admin/orders", admin))
        .bodyJson()
        .extractingPath("$[0].discountCode")
        .isEqualTo("NUAGIA");
  }

  @Test
  void aCodeCanOnlyBeTriedOnHeldSeats() {
    codes.create("GIAM10", Kind.PERCENT, 10, TODAY, 5);

    assertThat(offer(an, "GIAM10")).hasStatus(409);
    assertThat(send(HttpMethod.POST, "/api/sessions/0/discount", an, "{\"code\": \"GIAM10\"}"))
        .hasStatus(404);
    assertThat(
            mvc.post()
                .uri("/api/sessions/" + session + "/discount")
                .with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"code\": \"GIAM10\"}"))
        .hasStatus(401);
  }

  @Test
  void guessingCodesIsLimitedButRealCodesAreNotCounted() {
    codes.create("GIAM10", Kind.PERCENT, 10, TODAY, 5);
    hold(an, seats.get(0));
    hold(binh, seats.get(1));

    for (int i = 0; i < 30; i++) assertThat(offer(an, "GIAM10")).hasStatusOk();
    for (int i = 0; i < 20; i++) assertRefused(offer(an, "DOAN" + i), "UNKNOWN");
    assertThat(offer(an, "GIAM10")).hasStatus(429).containsHeader("Retry-After");
    assertThat(offer(binh, "GIAM10")).hasStatusOk();
  }

  @Test
  void adminsCreateAndStopCodes() {
    String body =
        """
        {"code": " tet2027 ", "kind": "PERCENT", "value": 20, "lastDay": "%s", "maxUses": 100}
        """
            .formatted(TODAY);
    var created = send(HttpMethod.POST, "/api/admin/discounts", admin, body);
    assertThat(created).hasStatusOk();
    var first = assertThat(created).bodyJson();
    first.extractingPath("$[0].code").isEqualTo("TET2027");
    first.extractingPath("$[0].lastDay").isEqualTo(TODAY.toString());
    first.extractingPath("$[0].used").isEqualTo(0);
    first.extractingPath("$[0].isStopped").isEqualTo(false);
    first.extractingPath("$[0].isExpired").isEqualTo(false);
    assertThat(send(HttpMethod.POST, "/api/admin/discounts", admin, body)).hasStatus(409);

    long id = codes.find("TET2027").orElseThrow().id();
    String path = "/api/admin/discounts/" + id + "/stopped";
    assertThat(send(HttpMethod.PUT, path, admin, "{\"isStopped\": true}"))
        .bodyJson()
        .extractingPath("$[0].isStopped")
        .isEqualTo(true);
    hold(an, seats.get(0));
    assertRefused(offer(an, "TET2027"), "STOPPED");
    send(HttpMethod.PUT, path, admin, "{\"isStopped\": false}");
    assertThat(offer(an, "TET2027")).hasStatusOk();

    assertThat(send(HttpMethod.PUT, path, admin, "{}")).hasStatus(400);
    assertThat(
            send(HttpMethod.PUT, "/api/admin/discounts/0/stopped", admin, "{\"isStopped\": true}"))
        .hasStatus(404);
  }

  @Test
  void rejectsBadCodes() {
    String good =
        """
        {"code": "TET", "kind": "PERCENT", "value": 100, "lastDay": "%s", "maxUses": 1}
        """
            .formatted(TODAY);
    for (String bad :
        List.of(
            "{}",
            good.replace("TET", "TẾT"),
            good.replace("TET", "TE"),
            good.replace("TET", "T".repeat(21)),
            good.replace("100", "101"),
            good.replace("100", "0"),
            good.replace("100", "9.5"),
            good.replace("PERCENT", "FREE"),
            good.replace("\"PERCENT\"", "null"),
            good.replace(TODAY.toString(), TODAY.minusDays(1).toString()),
            good.replace("\"" + TODAY + "\"", "null"),
            good.replace("\"maxUses\": 1", "\"maxUses\": 0"))) {
      assertThat(send(HttpMethod.POST, "/api/admin/discounts", admin, bad)).as(bad).hasStatus(400);
    }
    assertThat(codes.findAll()).isEmpty();
    assertThat(send(HttpMethod.POST, "/api/admin/discounts", admin, good)).hasStatusOk();
  }

  /** PostgreSQL không nhận ký tự NUL, không chặn trước thì thành lỗi 500. */
  @Test
  void rejectsControlCharactersAndLongText() {
    Hold hold = hold(an, seats.get(0));
    for (String bad : List.of("A\\u0000B", "A".repeat(101))) {
      assertThat(offer(an, bad)).as(bad).hasStatus(400);
      assertThat(pay(an, hold, hold.total(), bad, "k", "SUCCESS")).as(bad).hasStatus(400);
    }
  }

  @Test
  void onlyAdminsManageCodes() {
    LoggedInUser staff = createUser("staff@example.com", "STAFF");
    for (LoggedInUser person : List.of(an, staff)) {
      assertThat(get("/api/admin/discounts", person)).hasStatus(403);
      assertThat(send(HttpMethod.POST, "/api/admin/discounts", person, "{}")).hasStatus(403);
      assertThat(send(HttpMethod.PUT, "/api/admin/discounts/1/stopped", person, "{}"))
          .hasStatus(403);
    }
  }

  /** Dù code có lỗi thì database vẫn phải chặn. */
  @Test
  void theDatabaseNeverCountsMoreUsesThanAllowed() {
    codes.create("MOTLUOT", Kind.PERCENT, 10, TODAY, 1);
    long id = codes.find("MOTLUOT").orElseThrow().id();
    codes.countUse(id);

    assertThatThrownBy(() -> codes.countUse(id))
        .isInstanceOf(DataIntegrityViolationException.class);
  }

  private static void assertRefused(MvcTestResult response, String reason) {
    assertThat(response).hasStatus(422);
    assertThat(response).bodyJson().extractingPath("$.discountProblem").isEqualTo(reason);
  }

  private void setPrice(long seat, long price) {
    jdbc.sql(
            "UPDATE session_seats SET list_price = :price WHERE session_id = :id AND seat_id = :seat")
        .param("price", price)
        .param("id", session)
        .param("seat", seat)
        .update();
  }

  private int used(String code) {
    return codes.find(code).orElseThrow().used();
  }

  private Hold hold(LoggedInUser user, Long... seatIds) {
    return holds.hold(session, user.getId(), Set.of(seatIds)).orElseThrow().myHold();
  }

  private OrderWithTickets onlyOrderOf(LoggedInUser user) {
    List<OrderRepository.Order> mine = orders.findByUser(user.getId());
    assertThat(mine).hasSize(1);
    return orders.findByIdAndUser(mine.getFirst().id(), user.getId()).orElseThrow();
  }

  private MvcTestResult offer(LoggedInUser user, String code) {
    return send(
        HttpMethod.POST,
        "/api/sessions/" + session + "/discount",
        user,
        "{\"code\": \"%s\"}".formatted(code));
  }

  private MvcTestResult pay(
      LoggedInUser user, Hold hold, long total, String code, String key, String payment) {
    String body =
        """
        {"sessionId": %d, "seatIds": %s, "total": %d, "idempotencyKey": "%s",
         "simulatedPayment": "%s", "discountCode": %s}
        """
            .formatted(
                session,
                hold.seatIds(),
                total,
                key,
                payment,
                code == null ? null : "\"" + code + "\"");
    return send(HttpMethod.POST, "/api/orders", user, body);
  }

  private MvcTestResult send(HttpMethod method, String path, LoggedInUser user, String body) {
    return mvc.method(method)
        .uri(path)
        .with(user(user))
        .with(csrf())
        .contentType(MediaType.APPLICATION_JSON)
        .content(body)
        .exchange();
  }

  private MvcTestResult get(String path, LoggedInUser user) {
    return mvc.get().uri(path).with(user(user)).exchange();
  }

  private LoggedInUser createUser(String email, String role) {
    jdbc.sql("INSERT INTO users (email, password_hash, role) VALUES (:email, 'x', :role)")
        .param("email", email)
        .param("role", role)
        .update();
    return (LoggedInUser) accounts.loadUserByUsername(email);
  }
}
