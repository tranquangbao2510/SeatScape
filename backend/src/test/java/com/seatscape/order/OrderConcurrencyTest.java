package com.seatscape.order;

import static com.seatscape.Crowd.race;
import static com.seatscape.CsrfPair.csrf;
import static com.seatscape.order.OrderApiIntegrationTest.bodyOf;
import static java.util.stream.Collectors.toSet;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.seatscape.Crowd;
import com.seatscape.TestDatabase;
import com.seatscape.account.LoggedInUser;
import com.seatscape.event.HoldRepository;
import com.seatscape.event.HoldRepository.Hold;
import com.seatscape.event.HoldRepository.SeatsTakenException;
import com.seatscape.order.OrderRepository.OrderWithTickets;
import com.seatscape.order.OrderService.HoldChangedException;
import com.seatscape.order.OrderService.Purchase;
import com.seatscape.order.OrderService.SimulatedPayment;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterEach;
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
import org.springframework.transaction.support.TransactionOperations;

/**
 * Nhiều yêu cầu trả tiền cùng lúc trên PostgreSQL thật. Không dùng {@code @Transactional}: mỗi yêu
 * cầu phải có giao dịch riêng, nên test tự dọn dữ liệu.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({TestDatabase.class, Crowd.class})
class OrderConcurrencyTest {

  private static final int PEOPLE = 40;

  @Autowired MockMvcTester mvc;
  @Autowired HoldRepository holds;
  @Autowired OrderService orders;
  @Autowired JdbcClient jdbc;
  @Autowired UserDetailsService accounts;
  @Autowired TransactionOperations transactions;

  private long session;
  private List<Long> seats;
  private List<LoggedInUser> people;

  @BeforeEach
  void createPeople() {
    session = jdbc.sql("SELECT min(id) FROM event_sessions").query(Long.class).single();
    seats =
        jdbc.sql("SELECT seat_id FROM session_seats WHERE session_id = :id ORDER BY seat_id")
            .param("id", session)
            .query(Long.class)
            .list();
    people =
        IntStream.range(0, PEOPLE)
            .mapToObj("mua-%d@example.com"::formatted)
            .map(this::createUser)
            .toList();
  }

  @AfterEach
  void cleanUp() {
    jdbc.sql("DELETE FROM tickets").update();
    jdbc.sql(
            """
            UPDATE session_seats
            SET status = 'AVAILABLE', held_by = NULL, hold_expires_at = NULL, order_id = NULL,
                released_by = NULL, released_at = NULL, released_turn_ends_at = NULL
            WHERE status <> 'AVAILABLE' OR released_by IS NOT NULL
            """)
        .update();
    jdbc.sql("DELETE FROM orders").update();
    jdbc.sql("DELETE FROM users WHERE email LIKE 'mua-%'").update();
  }

  /**
   * Bấm liên tục, hay mạng chập chờn nên trình duyệt gửi lại: qua cả đăng nhập, CSRF, controller.
   */
  @Test
  void the200CopiesOfOneRequestMakeOneOrder() throws Exception {
    LoggedInUser person = people.getFirst();
    String body = bodyOf(session, hold(person, seats.get(0), seats.get(1)), "k", "SUCCESS");

    List<String> answers =
        race(
            Collections.nCopies(
                200,
                () -> {
                  var response =
                      mvc.post()
                          .uri("/api/orders")
                          .with(user(person))
                          .with(csrf())
                          .contentType(MediaType.APPLICATION_JSON)
                          .content(body)
                          .exchange()
                          .getResponse();
                  return response.getStatus() + response.getContentAsString();
                }));

    assertThat(answers).allMatch(answer -> answer.startsWith("200"));
    assertThat(Set.copyOf(answers)).hasSize(1);
    assertThat(count("orders")).isEqualTo(1);
    assertThat(count("tickets")).isEqualTo(2);
  }

  /** Mỗi tab có mã riêng nên không phải là gửi lại: chỉ một tab mua được. */
  @Test
  void manyTabsCannotBuyTheSameSeatsTwice() throws Exception {
    LoggedInUser person = people.getFirst();
    Hold hold = hold(person, seats.get(0), seats.get(1));
    List<Callable<Boolean>> requests = new ArrayList<>();
    for (int tab = 0; tab < 100; tab++) {
      String key = "tab-" + tab;
      requests.add(() -> tryBuy(person, hold, key));
    }

    assertThat(race(requests)).filteredOn(isBought -> isBought).hasSize(1);
    assertThat(count("orders")).isEqualTo(1);
    assertThat(count("tickets")).isEqualTo(2);
  }

  @Test
  void manyDeclinedPaymentsAtOnceLeaveOneOrder() throws Exception {
    LoggedInUser person = people.getFirst();
    Hold hold = hold(person, seats.get(0));
    List<Callable<Long>> requests = new ArrayList<>();
    for (int tab = 0; tab < 100; tab++) {
      var purchase =
          new Purchase(
              session, hold.seatIds(), hold.total(), "tab-" + tab, SimulatedPayment.DECLINED);
      requests.add(() -> orders.buy(person.getId(), purchase).orElseThrow().order().id());
    }

    assertThat(Set.copyOf(race(requests))).hasSize(1);
    assertThat(count("orders")).isEqualTo(1);
  }

  /**
   * Người mua, người đổi ghế và người giành ghế cùng lúc. Không được chờ vòng tròn hay bán trùng.
   */
  @Test
  void buyingWhileOthersGrabSeatsNeverSellsASeatTwice() throws Exception {
    Random random = new Random(7);
    List<Callable<Boolean>> requests = new ArrayList<>();
    for (int i = 0; i < PEOPLE; i++) {
      LoggedInUser person = people.get(i);
      Hold hold = hold(person, seats.get(i), seats.get(i + PEOPLE));
      requests.add(() -> tryBuy(person, hold, "dau"));
      for (int round = 0; round < 4; round++) {
        String key = "vong-" + round;
        Set<Long> wanted = random.ints(3, 0, 3 * PEOPLE).mapToObj(seats::get).collect(toSet());
        requests.add(() -> {
          try {
            var held = holds.hold(session, person.getId(), wanted).orElseThrow().myHold();
            return tryBuy(person, held, key);
          } catch (SeatsTakenException e) {
            return false;
          }
        });
      }
    }
    Collections.shuffle(requests, random);

    List<Boolean> results = race(requests);

    int sold =
        jdbc.sql("SELECT count(*) FROM session_seats WHERE status = 'SOLD'")
            .query(Integer.class)
            .single();
    assertThat(count("orders")).isEqualTo(Collections.frequency(results, true)).isPositive();
    assertThat(count("tickets")).isEqualTo(sold);
    int wrongOrders =
        jdbc.sql(
                """
                SELECT count(*) FROM orders o
                WHERE o.seat_ids <> ARRAY(
                        SELECT seat_id FROM tickets WHERE order_id = o.id ORDER BY seat_id)
                   OR o.total <> (SELECT sum(price) FROM session_seats WHERE order_id = o.id)
                """)
            .query(Integer.class)
            .single();
    assertThat(wrongOrders).isZero();
  }

  /** Giờ phải tính lúc đã khoá được ghế, không phải lúc bắt đầu chờ. */
  @Test
  void aHoldThatExpiresWhileWaitingForALockCannotBePaidFor() throws Exception {
    LoggedInUser person = people.getFirst();
    Hold hold = hold(person, seats.getFirst());

    try (var thread = Executors.newSingleThreadExecutor()) {
      Future<Boolean> answer =
          transactions.execute(status -> {
            jdbc.sql("SELECT seat_id FROM session_seats WHERE held_by = :id FOR UPDATE")
                .param("id", person.getId())
                .query(Long.class)
                .single();
            var request = thread.submit(() -> tryBuy(person, hold, "k"));
            waitUntilSomeoneIsBlocked();
            jdbc.sql(
                    "UPDATE session_seats SET hold_expires_at = clock_timestamp() WHERE held_by = :id")
                .param("id", person.getId())
                .update();
            return request;
          });
      assertThat(answer.get()).isFalse();
    }
    assertThat(count("orders")).isZero();
  }

  private void waitUntilSomeoneIsBlocked() {
    String blocked = "SELECT count(*) FROM pg_locks WHERE NOT granted";
    long giveUpAt = System.nanoTime() + 30_000_000_000L;
    while (jdbc.sql(blocked).query(Integer.class).single() == 0) {
      if (System.nanoTime() > giveUpAt) throw new IllegalStateException("Không ai chờ khoá cả");
      Thread.onSpinWait();
    }
  }

  /** Hỏng ở bước cuối cùng thì cả đơn lẫn việc bán ghế phải được huỷ theo. */
  @Test
  void whenATicketCannotBeIssuedNothingIsSold() {
    LoggedInUser person = people.getFirst();
    buy(person, hold(person, seats.get(0)), "cu");
    // Giả vờ có lỗi ở đâu đó làm ghế đã có vé trống trở lại.
    jdbc.sql("UPDATE session_seats SET status = 'AVAILABLE', order_id = NULL WHERE status = 'SOLD'")
        .update();
    Hold hold = hold(person, seats.get(0), seats.get(1));

    assertThatThrownBy(() -> buy(person, hold, "moi")).isInstanceOf(DuplicateKeyException.class);

    assertThat(count("orders")).isEqualTo(1);
    assertThat(count("tickets")).isEqualTo(1);
    assertThat(holds.findAvailability(session, person.getId()).orElseThrow().myHold().seatIds())
        .isEqualTo(hold.seatIds());
  }

  private Hold hold(LoggedInUser person, Long... seatIds) {
    return holds.hold(session, person.getId(), Set.of(seatIds)).orElseThrow().myHold();
  }

  private OrderWithTickets buy(LoggedInUser person, Hold hold, String key) {
    var purchase =
        new Purchase(session, hold.seatIds(), hold.total(), key, SimulatedPayment.SUCCESS);
    return orders.buy(person.getId(), purchase).orElseThrow();
  }

  private boolean tryBuy(LoggedInUser person, Hold hold, String key) {
    try {
      buy(person, hold, key);
      return true;
    } catch (HoldChangedException e) {
      return false;
    }
  }

  private int count(String table) {
    return jdbc.sql("SELECT count(*) FROM " + table).query(Integer.class).single();
  }

  private LoggedInUser createUser(String email) {
    jdbc.sql("INSERT INTO users (email, password_hash) VALUES (:email, 'x')")
        .param("email", email)
        .update();
    return (LoggedInUser) accounts.loadUserByUsername(email);
  }
}
