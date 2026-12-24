package com.seatscape.order;

import static com.seatscape.Crowd.race;
import static org.assertj.core.api.Assertions.assertThat;

import com.seatscape.Crowd;
import com.seatscape.TestDatabase;
import com.seatscape.event.HoldRepository;
import com.seatscape.event.HoldRepository.Hold;
import com.seatscape.event.HoldRepository.NotOnSaleException;
import com.seatscape.event.HoldRepository.SeatsTakenException;
import com.seatscape.event.ProgrammeConflictException;
import com.seatscape.order.CheckInService.Result;
import com.seatscape.order.DiscountRepository.Kind;
import com.seatscape.order.OrderRepository.OrderWithTickets;
import com.seatscape.order.OrderService.HoldChangedException;
import com.seatscape.order.OrderService.Purchase;
import com.seatscape.order.OrderService.SimulatedPayment;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Huỷ vé đúng lúc có chuyện khác xảy ra, trên PostgreSQL thật. Mỗi yêu cầu có giao dịch riêng nên
 * test tự dọn dữ liệu.
 */
@SpringBootTest
@Import({TestDatabase.class, Crowd.class})
class CancellationConcurrencyTest {

  private static final int PEOPLE = 20;

  @Autowired CancellationService cancellations;
  @Autowired CheckInService checkIns;
  @Autowired HoldRepository holds;
  @Autowired OrderService service;
  @Autowired OrderRepository orders;
  @Autowired DiscountRepository codes;
  @Autowired JdbcClient jdbc;

  private long session;
  private List<Long> seats;
  private List<Long> people;

  @BeforeEach
  void createPeople() {
    session =
        jdbc.sql(
                """
                INSERT INTO event_sessions (event_id, venue_id, starts_at)
                SELECT event_id, venue_id, now() + interval '100 days' FROM event_sessions
                ORDER BY id LIMIT 1 RETURNING id
                """)
            .query(Long.class)
            .single();
    jdbc.sql(
            """
            INSERT INTO session_seats (session_id, seat_id, price, list_price)
            SELECT :id, seats.id, 70000, 70000
            FROM seats JOIN event_sessions s ON s.venue_id = seats.venue_id
            WHERE s.id = :id AND is_active ORDER BY seats.id LIMIT 60
            """)
        .param("id", session)
        .update();
    seats =
        jdbc.sql("SELECT seat_id FROM session_seats WHERE session_id = :id ORDER BY seat_id")
            .param("id", session)
            .query(Long.class)
            .list();
    people =
        IntStream.range(0, PEOPLE)
            .mapToObj(i ->
                jdbc.sql(
                        "INSERT INTO users (email, password_hash) VALUES (:email, 'x') RETURNING id")
                    .param("email", "huy-%d@example.com".formatted(i))
                    .query(Long.class)
                    .single())
            .toList();
    codes.create("HUYVE", Kind.PERCENT, 10, LocalDate.now().plusDays(2), 100);
  }

  @AfterEach
  void cleanUp() {
    for (String sql :
        List.of(
            "DELETE FROM tickets",
            "DELETE FROM session_seats WHERE session_id = " + session,
            "DELETE FROM orders",
            "DELETE FROM dropped_showtimes",
            "DELETE FROM event_sessions WHERE id = " + session,
            "DELETE FROM discount_codes",
            "DELETE FROM users WHERE email LIKE 'huy-%'")) {
      jdbc.sql(sql).update();
    }
  }

  @Test
  void the100ClicksOnCancelRefundOnce() throws Exception {
    long person = people.getFirst();
    OrderWithTickets bought = buy(person, 0, 1);
    Set<Long> all = Set.of(bought.tickets().get(0).id(), bought.tickets().get(1).id());

    List<OrderWithTickets> answers =
        race(
            Collections.nCopies(
                100,
                () -> cancellations.cancelTickets(person, bought.order().id(), all).orElseThrow()));

    assertThat(answers)
        .allSatisfy(it -> {
          assertThat(it.order().status()).isEqualTo("CANCELLED");
          assertThat(it.order().refunded()).isEqualTo(bought.order().total());
        });
    assertThat(codes.find("HUYVE").orElseThrow().used()).isZero();
  }

  /** Vừa được hoàn tiền vừa vào được cửa thì là xem chùa. */
  @RepeatedTest(10)
  void aTicketIsEitherCancelledOrLetsSomeoneIn() throws Exception {
    long person = people.getFirst();
    OrderWithTickets bought = buy(person, 0);
    var ticket = bought.tickets().getFirst();
    List<Callable<Boolean>> requests = new ArrayList<>();
    for (int i = 0; i < 10; i++) {
      requests.add(() ->
          checkIns.checkIn(session, ticket.qrToken().toString(), person).orElseThrow().result()
              == Result.ADMITTED);
      requests.add(() -> {
        try {
          cancellations.cancelTickets(person, bought.order().id(), Set.of(ticket.id()));
        } catch (CancellationRefusedException e) {
          assertThat(e.reason()).isEqualTo(CancellationRefusedException.Reason.USED);
        }
        return false;
      });
    }

    boolean isAdmitted = race(requests).contains(true);

    String status =
        orders.findByIdAndUser(bought.order().id(), person).orElseThrow().order().status();
    assertThat(status).isEqualTo(isAdmitted ? "PAID" : "CANCELLED");
  }

  /** Mỗi người mua, huỷ rồi mua lại, cùng giành vài ghế và cùng dùng một mã. */
  @Test
  void buyingAndCancellingTogetherNeverSellsASeatTwice() throws Exception {
    List<Callable<Boolean>> requests = new ArrayList<>();
    for (long person : people) {
      requests.add(() -> {
        for (int round = 0; round < 10; round++) {
          try {
            OrderWithTickets bought = buy(person, round % 3, round % 3 + 1);
            cancellations.cancelTickets(
                person, bought.order().id(), Set.of(bought.tickets().getFirst().id()));
            if (round % 2 == 0) {
              cancellations.cancelTickets(
                  person, bought.order().id(), Set.of(bought.tickets().getLast().id()));
            }
          } catch (SeatsTakenException | DiscountRefusedException e) {
            // Người khác nhanh hơn, hoặc còn một đơn dùng mã này.
          }
        }
        return true;
      });
    }
    race(requests);
    assertConsistent();
  }

  /** Suất bị huỷ giữa lúc đang bán đông nhất: không ai mất tiền mà không có vé. */
  @RepeatedTest(5)
  void cancellingTheSessionWhilePeopleBuyRefundsEveryone() throws Exception {
    for (int i = 0; i < 5; i++) buy(people.get(i), i);
    List<Callable<Boolean>> requests = new ArrayList<>();
    for (int i = 5; i < PEOPLE; i++) {
      int index = i;
      requests.add(() -> {
        try {
          OrderWithTickets bought = buy(people.get(index), index, index + PEOPLE);
          cancellations.cancelTickets(
              people.get(index), bought.order().id(), Set.of(bought.tickets().getFirst().id()));
        } catch (NotOnSaleException | HoldChangedException | CancellationRefusedException e) {
          // Suất vừa bị huỷ.
        }
        return false;
      });
    }
    for (int i = 0; i < 3; i++) {
      requests.add(() -> {
        try {
          return cancellations.cancelSession(people.getFirst(), session, "Mất điện").isPresent();
        } catch (ProgrammeConflictException e) {
          return false;
        }
      });
    }

    assertThat(race(requests)).containsOnlyOnce(true);

    assertConsistent();
    assertThat(count("SELECT count(*) FROM tickets WHERE status = 'VALID'")).isZero();
    assertThat(count("SELECT count(*) FROM orders WHERE status = 'PAID'")).isZero();
    assertThat(
            count(
                "SELECT count(*) FROM session_seats WHERE status <> 'AVAILABLE' AND session_id = "
                    + session))
        .isZero();
    assertThat(codes.find("HUYVE").orElseThrow().used()).isZero();
  }

  /** Hai bên đều khoá ghế trước rồi mới tới vé. Không cùng thứ tự thì chúng chờ nhau mãi. */
  @RepeatedTest(10)
  void ticketsAndTheirSessionCancelledTogetherNeverDeadlock() throws Exception {
    List<Callable<Boolean>> requests = new ArrayList<>();
    for (int i = 0; i < PEOPLE; i++) {
      long person = people.get(i);
      OrderWithTickets bought = buy(person, i);
      Set<Long> all = Set.of(bought.tickets().getFirst().id());
      requests.add(() ->
          cancellations.cancelTickets(person, bought.order().id(), all).orElseThrow().canCancel());
    }
    requests.add(
        PEOPLE / 2,
        () -> cancellations.cancelSession(people.getFirst(), session, "Mất điện").isPresent());

    race(requests);

    assertConsistent();
    assertThat(count("SELECT count(*) FROM orders WHERE status = 'CANCELLED'")).isEqualTo(PEOPLE);
    assertThat(codes.find("HUYVE").orElseThrow().used()).isZero();
  }

  private void assertConsistent() {
    assertThat(
            count(
                """
                SELECT count(*) FROM session_seats seat
                FULL JOIN (SELECT * FROM tickets WHERE status = 'VALID') t
                  ON t.session_id = seat.session_id AND t.seat_id = seat.seat_id
                WHERE (seat.status = 'SOLD') IS DISTINCT FROM (t.id IS NOT NULL)
                   OR seat.order_id IS DISTINCT FROM t.order_id
                """))
        .isZero();
    assertThat(
            count(
                """
                SELECT count(*) FROM orders o
                WHERE (status = 'PAID') <> EXISTS (
                  SELECT FROM tickets WHERE order_id = o.id AND status = 'VALID')
                """))
        .isZero();
    assertThat(codes.find("HUYVE").orElseThrow().used())
        .isEqualTo(
            count(
                "SELECT count(*) FROM orders WHERE status = 'PAID' AND discount_code_id IS NOT NULL"));
  }

  private int count(String sql) {
    return jdbc.sql(sql).query(Integer.class).single();
  }

  private OrderWithTickets buy(long person, int... indexes) {
    Set<Long> wanted = new HashSet<>();
    for (int index : indexes) wanted.add(seats.get(index));
    Hold hold = holds.hold(session, person, wanted).orElseThrow().myHold();
    if (hold == null) throw new HoldChangedException();
    long discount = codes.find("HUYVE").orElseThrow().discountOf(hold.total());
    var purchase =
        new Purchase(
            session,
            hold.seatIds(),
            hold.total() - discount,
            UUID.randomUUID().toString(),
            SimulatedPayment.SUCCESS,
            "HUYVE");
    return service.buy(person, purchase).orElseThrow();
  }
}
