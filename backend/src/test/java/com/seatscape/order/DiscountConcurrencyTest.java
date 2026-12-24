package com.seatscape.order;

import static com.seatscape.Crowd.race;
import static org.assertj.core.api.Assertions.assertThat;

import com.seatscape.Crowd;
import com.seatscape.TestDatabase;
import com.seatscape.account.LoggedInUser;
import com.seatscape.event.HoldRepository;
import com.seatscape.event.HoldRepository.Hold;
import com.seatscape.order.DiscountRefusedException.Reason;
import com.seatscape.order.DiscountRepository.Kind;
import com.seatscape.order.OrderService.Purchase;
import com.seatscape.order.OrderService.SimulatedPayment;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.userdetails.UserDetailsService;

/**
 * Nhiều người dùng một mã cùng lúc trên PostgreSQL thật. Không dùng {@code @Transactional}: mỗi yêu
 * cầu phải có giao dịch riêng, nên test tự dọn dữ liệu.
 */
@SpringBootTest
@Import({TestDatabase.class, Crowd.class})
class DiscountConcurrencyTest {

  private static final int PEOPLE = 60;
  private static final int MAX_USES = 7;

  @Autowired HoldRepository holds;
  @Autowired OrderService orders;
  @Autowired DiscountRepository codes;
  @Autowired JdbcClient jdbc;
  @Autowired UserDetailsService accounts;

  private List<Long> sessions;
  private List<Long> seats;
  private List<LoggedInUser> people;

  @BeforeEach
  void createPeople() {
    codes.create("GIAM10", Kind.PERCENT, 10, LocalDate.now().plusDays(2), MAX_USES);
    // Các suất của cùng một phòng, để dùng chung danh sách ghế.
    sessions =
        jdbc.sql(
                """
                SELECT id FROM event_sessions
                WHERE venue_id = (SELECT venue_id FROM event_sessions ORDER BY id LIMIT 1)
                ORDER BY id LIMIT 2
                """)
            .query(Long.class)
            .list();
    seats =
        jdbc.sql("SELECT seat_id FROM session_seats WHERE session_id = :id ORDER BY seat_id")
            .param("id", sessions.getFirst())
            .query(Long.class)
            .list();
    people =
        IntStream.range(0, PEOPLE)
            .mapToObj("giam-%d@example.com"::formatted)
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
    jdbc.sql("DELETE FROM discount_codes").update();
    jdbc.sql("DELETE FROM users WHERE email LIKE 'giam-%'").update();
  }

  @Test
  void aCrowdNeverUsesACodeMoreOftenThanAllowed() throws Exception {
    List<Callable<String>> requests = new ArrayList<>();
    for (int i = 0; i < PEOPLE; i++) {
      LoggedInUser person = people.get(i);
      Hold hold = hold(sessions.getFirst(), person, seats.get(2 * i), seats.get(2 * i + 1));
      requests.add(() -> buy(sessions.getFirst(), person, hold));
    }

    List<String> results = race(requests);

    assertThat(Collections.frequency(results, "PAID")).isEqualTo(MAX_USES);
    assertThat(Collections.frequency(results, Reason.USED_UP.name())).isEqualTo(PEOPLE - MAX_USES);
    assertThat(codes.find("GIAM10").orElseThrow().used()).isEqualTo(MAX_USES);
    assertThat(count("SELECT count(*) FROM orders WHERE status = 'PAID' AND discount > 0"))
        .isEqualTo(MAX_USES);
    // Ai không kịp dùng mã thì không mất ghế, và không có vé nào.
    assertThat(count("SELECT count(*) FROM tickets")).isEqualTo(2 * MAX_USES);
    assertThat(count("SELECT count(*) FROM session_seats WHERE status = 'HELD'"))
        .isEqualTo(2 * (PEOPLE - MAX_USES));
    assertThat(
            count(
                """
                SELECT count(*) FROM orders o
                WHERE o.discount <> (SELECT sum(discount) FROM tickets WHERE order_id = o.id)
                   OR o.original_total <> (SELECT sum(price) FROM tickets WHERE order_id = o.id)
                """))
        .isZero();
  }

  /** Giữ ghế ở hai suất rồi trả tiền cả hai cùng lúc bằng một mã. */
  @Test
  void onePersonCannotUseACodeTwiceAtOnce() throws Exception {
    List<Callable<String>> requests = new ArrayList<>();
    for (int i = 0; i < 3; i++) {
      LoggedInUser person = people.get(i);
      for (long session : sessions) {
        Hold hold = hold(session, person, seats.get(i));
        requests.add(() -> buy(session, person, hold));
      }
    }

    List<String> results = race(requests);

    assertThat(Collections.frequency(results, "PAID")).isEqualTo(3);
    assertThat(Collections.frequency(results, Reason.ALREADY_USED.name())).isEqualTo(3);
    assertThat(codes.find("GIAM10").orElseThrow().used()).isEqualTo(3);
  }

  private Hold hold(long session, LoggedInUser person, Long... seatIds) {
    return holds.hold(session, person.getId(), Set.of(seatIds)).orElseThrow().myHold();
  }

  /** Trả về trạng thái đơn, hoặc lý do không dùng được mã. */
  private String buy(long session, LoggedInUser person, Hold hold) {
    var purchase =
        new Purchase(
            session,
            hold.seatIds(),
            hold.total() - hold.total() / 10,
            "k-" + session,
            SimulatedPayment.SUCCESS,
            "GIAM10");
    try {
      return orders.buy(person.getId(), purchase).orElseThrow().order().status();
    } catch (DiscountRefusedException e) {
      return e.reason().name();
    }
  }

  private int count(String sql) {
    return jdbc.sql(sql).query(Integer.class).single();
  }

  private LoggedInUser createUser(String email) {
    jdbc.sql("INSERT INTO users (email, password_hash) VALUES (:email, 'x')")
        .param("email", email)
        .update();
    return (LoggedInUser) accounts.loadUserByUsername(email);
  }
}
