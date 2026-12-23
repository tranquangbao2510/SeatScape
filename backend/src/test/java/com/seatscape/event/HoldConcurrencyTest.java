package com.seatscape.event;

import static com.seatscape.event.CsrfPair.csrf;
import static java.util.stream.Collectors.toSet;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.seatscape.TestDatabase;
import com.seatscape.account.LoggedInUser;
import com.seatscape.event.EventRepository.SeatPrice;
import com.seatscape.event.HoldRepository.SeatsTakenException;
import com.zaxxer.hikari.HikariDataSource;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;
import javax.sql.DataSource;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.transaction.support.TransactionOperations;

/**
 * Nhiều người giành ghế cùng lúc trên PostgreSQL thật. Không dùng {@code @Transactional}: mỗi yêu
 * cầu phải có giao dịch riêng thì mới giành nhau thật, nên test tự dọn dữ liệu.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import({TestDatabase.class, HoldConcurrencyTest.Pool.class})
class HoldConcurrencyTest {

  private static final int PEOPLE = 200;

  /**
   * Dùng chung một số kết nối như app thật. Mở 200 kết nối mới một lúc thì rất chậm trên Windows.
   */
  @TestConfiguration(proxyBeanMethods = false)
  static class Pool {

    @Bean
    @Primary
    DataSource pool(EmbeddedPostgres postgres) {
      var pool = new HikariDataSource();
      pool.setJdbcUrl(postgres.getJdbcUrl("postgres", "postgres"));
      pool.setMaximumPoolSize(40);
      return pool;
    }
  }

  @Autowired MockMvcTester mvc;
  @Autowired EventRepository events;
  @Autowired HoldRepository holds;
  @Autowired JdbcClient jdbc;
  @Autowired UserDetailsService accounts;
  @Autowired EventSeeder seeder;
  @Autowired TransactionOperations transactions;

  private long session;
  private List<Long> seats;
  private List<LoggedInUser> people;

  /** Không nằm trong {@link #people}. */
  private LoggedInUser latecomer;

  @BeforeEach
  void createPeople() {
    session = jdbc.sql("SELECT min(id) FROM event_sessions").query(Long.class).single();
    seats = events.findPrices(session).stream().map(SeatPrice::seatId).toList();
    jdbc.sql(
            """
            INSERT INTO users (email, password_hash)
            SELECT 'dong-' || i || '@example.com', 'x' FROM generate_series(0, :people) AS i
            """)
        .param("people", PEOPLE)
        .update();
    latecomer = (LoggedInUser) accounts.loadUserByUsername("dong-0@example.com");
    people =
        IntStream.rangeClosed(1, PEOPLE)
            .mapToObj(i -> "dong-%d@example.com".formatted(i))
            .map(email -> (LoggedInUser) accounts.loadUserByUsername(email))
            .toList();
  }

  @AfterEach
  void cleanUp() {
    jdbc.sql(
            """
            UPDATE session_seats SET status = 'AVAILABLE', held_by = NULL, hold_expires_at = NULL
            WHERE status = 'HELD'
            """)
        .update();
    jdbc.sql("DELETE FROM users WHERE email LIKE 'dong-%'").update();
  }

  @Test
  void onlyOneOf200RequestsGetsTheSeat() throws Exception {
    List<Integer> statuses = race(people.stream().map(this::requestFirstSeat).toList());

    assertThat(statuses).filteredOn(status -> status == 200).hasSize(1);
    assertThat(statuses).filteredOn(status -> status == 409).hasSize(PEOPLE - 1);
    assertThat(holders()).hasSize(1);
  }

  /** Người giữ cũ không tham gia, để người thắng chắc chắn là người khác. */
  @Test
  void onlyOneOf200RequestsGetsASeatWhoseHoldHasExpired() throws Exception {
    holds.hold(session, latecomer.getId(), Set.of(seats.getFirst()));
    expireHolds();

    List<Integer> statuses = race(people.stream().map(this::requestFirstSeat).toList());

    assertThat(statuses).filteredOn(status -> status == 200).hasSize(1);
    assertThat(statuses).filteredOn(status -> status == 409).hasSize(PEOPLE - 1);
    long winner = people.get(statuses.indexOf(200)).getId();
    assertThat(holders()).containsExactly(new Holder(winner, 1));
  }

  /** Hết giờ trong lúc chờ khoá thì lượt giữ cũ không còn để mà đổi, phải tính 10 phút mới. */
  @Test
  void aHoldThatExpiresWhileWaitingForALockIsNotCarriedOver() throws Exception {
    long person = latecomer.getId();
    holds.hold(session, person, Set.of(seats.get(0)));
    jdbc.sql(
            "UPDATE session_seats SET hold_expires_at = now() + interval '1 second' WHERE held_by = :id")
        .param("id", person)
        .update();

    try (var thread = Executors.newSingleThreadExecutor()) {
      Future<Boolean> answer =
          transactions.execute(status -> {
            lockSeats(List.of(seats.get(1)));
            var request = thread.submit(() -> tryHold(latecomer, Set.of(seats.get(1))));
            jdbc.sql("SELECT pg_sleep(1.5)").query((rs, rowNum) -> 0).single();
            return request;
          });
      assertThat(answer.get()).isTrue();
    }

    assertThat(holds.findAvailability(session, person).orElseThrow().myHold().msLeft())
        .isGreaterThan(500_000);
  }

  /**
   * Backend nạp lại dữ liệu mẫu, có đổi giá, đúng lúc một người mới khoá xong nửa số ghế của mình.
   * Nó phải chờ người đó xong hẳn rồi mới đụng vào ghế, không thì hai bên chờ nhau mãi.
   */
  @Test
  void reloadingEventsWaitsForPeopleWhoAreHoldingSeats() throws Exception {
    jdbc.sql("UPDATE session_seats SET price = price + 1 WHERE session_id = :id")
        .param("id", session)
        .update();

    try (var thread = Executors.newSingleThreadExecutor()) {
      Future<?> reload =
          transactions.execute(status -> {
            lockSeats(seats.subList(seats.size() / 2, seats.size() / 2 + 1));
            var request =
                thread.submit(() -> {
                  seeder.run(null);
                  return true;
                });
            jdbc.sql("SELECT pg_sleep(1)").query((rs, rowNum) -> 0).single();
            lockSeats(seats);
            return request;
          });
      reload.get();
    }
  }

  /** Mọi nhóm bốn ghế đều chồng lên nhóm khác, và mỗi người gửi ghế theo một thứ tự khác nhau. */
  @Test
  void overlappingGroupsAreNeverHalfHeld() throws Exception {
    Random random = new Random(7);
    List<Callable<Boolean>> requests = new ArrayList<>();
    for (LoggedInUser person : people) {
      int start = random.nextInt(20);
      List<Long> group = new ArrayList<>(seats.subList(start, start + 4));
      Collections.shuffle(group, random);
      requests.add(() -> tryHold(person, new LinkedHashSet<>(group)));
    }

    List<Boolean> results = race(requests);

    List<Long> winners = new ArrayList<>();
    for (int i = 0; i < PEOPLE; i++) {
      if (results.get(i)) winners.add(people.get(i).getId());
    }
    assertThat(winners).isNotEmpty();
    List<Holder> holders = holders();
    assertThat(holders).extracting(Holder::seats).containsOnly(4);
    assertThat(holders).extracting(Holder::userId).containsExactlyInAnyOrderElementsOf(winners);
  }

  /**
   * Mọi người đều đang giữ ghế và cùng đổi sang ghế của nhau: dễ sinh ra cảnh chờ vòng tròn nhất.
   */
  @Test
  void peopleSwappingSeatsNeverDeadlock() throws Exception {
    int players = 40;
    for (int i = 0; i < players; i++) {
      holds.hold(session, people.get(i).getId(), Set.of(seats.get(i), seats.get(i + players)));
    }
    Random random = new Random(7);
    List<Callable<Boolean>> requests = new ArrayList<>();
    for (int round = 0; round < 10; round++) {
      for (LoggedInUser person : people.subList(0, players)) {
        Set<Long> wanted = random.ints(3, 0, 3 * players).mapToObj(seats::get).collect(toSet());
        requests.add(
            random.nextInt(5) == 0
                ? () -> holds.releaseAll(session, person.getId()).isPresent()
                : () -> tryHold(person, wanted));
      }
    }

    // Có giao dịch bị PostgreSQL huỷ vì chờ vòng tròn thì race() ném lỗi ra.
    assertThat(race(requests)).contains(true);
  }

  @Test
  void onePersonInManyTabsStillHoldsOnlyOneGroup() throws Exception {
    LoggedInUser person = people.getFirst();
    List<Callable<Boolean>> requests = new ArrayList<>();
    for (int tab = 0; tab < seats.size() / 2 && tab < 100; tab++) {
      Set<Long> pair = Set.of(seats.get(2 * tab), seats.get(2 * tab + 1));
      requests.add(() -> tryHold(person, pair));
    }

    assertThat(race(requests)).containsOnly(true);

    assertThat(holders()).containsExactly(new Holder(person.getId(), 2));
  }

  /** Đi qua cả phần đăng nhập, CSRF và controller. */
  private Callable<Integer> requestFirstSeat(LoggedInUser person) {
    return () ->
        mvc.post()
            .uri("/api/sessions/%d/holds".formatted(session))
            .with(user(person))
            .with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"seatIds\": [%d]}".formatted(seats.getFirst()))
            .exchange()
            .getResponse()
            .getStatus();
  }

  private boolean tryHold(LoggedInUser person, Set<Long> seatIds) {
    try {
      holds.hold(session, person.getId(), seatIds);
      return true;
    } catch (SeatsTakenException e) {
      return false;
    }
  }

  /** Cho mọi yêu cầu xuất phát cùng một lúc rồi chờ hết. Yêu cầu nào lỗi thì test lỗi theo. */
  private static <T> List<T> race(List<Callable<T>> requests) throws Exception {
    var start = new CountDownLatch(1);
    try (var threads = Executors.newFixedThreadPool(requests.size())) {
      List<Future<T>> answers = new ArrayList<>();
      for (Callable<T> request : requests) {
        answers.add(
            threads.submit(() -> {
              start.await();
              return request.call();
            }));
      }
      start.countDown();
      List<T> results = new ArrayList<>();
      for (Future<T> answer : answers) results.add(answer.get());
      return results;
    }
  }

  private void lockSeats(List<Long> seatIds) {
    jdbc.sql(
            """
            SELECT seat_id FROM session_seats
            WHERE session_id = :session AND seat_id IN (:seats) ORDER BY seat_id FOR UPDATE
            """)
        .param("session", session)
        .param("seats", seatIds)
        .query(Long.class)
        .list();
  }

  private void expireHolds() {
    jdbc.sql("UPDATE session_seats SET hold_expires_at = now() WHERE status = 'HELD'").update();
  }

  private record Holder(long userId, int seats) {}

  private List<Holder> holders() {
    return jdbc.sql(
            """
            SELECT held_by, count(*) AS seats FROM session_seats
            WHERE session_id = :id AND status = 'HELD' AND hold_expires_at > now()
            GROUP BY held_by
            """)
        .param("id", session)
        .query((rs, rowNum) -> new Holder(rs.getLong("held_by"), rs.getInt("seats")))
        .list();
  }
}
