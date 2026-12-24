package com.seatscape.event;

import static com.seatscape.Crowd.race;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.seatscape.Crowd;
import com.seatscape.TestDatabase;
import com.seatscape.event.QueueRepository.Turn;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Mở bán, 200 người cùng vào một lúc. Không dùng {@code @Transactional}: mỗi yêu cầu phải có giao
 * dịch riêng, nên test tự dọn dữ liệu.
 */
@SpringBootTest
@Import({TestDatabase.class, Crowd.class})
class QueueConcurrencyTest {

  private static final int PEOPLE = 200;
  private static final int MAX_INSIDE = 7;

  @Autowired QueueRepository queues;
  @Autowired HoldRepository holds;
  @Autowired JdbcClient jdbc;
  @Autowired TransactionTemplate transactions;

  private long session;
  private List<Long> users;
  private List<Long> seats;

  @BeforeEach
  void openTheSale() {
    session = jdbc.sql("SELECT min(id) FROM event_sessions").query(Long.class).single();
    seats =
        jdbc.sql("SELECT seat_id FROM session_seats WHERE session_id = :id ORDER BY seat_id")
            .param("id", session)
            .query(Long.class)
            .list();
    users =
        jdbc.sql(
                """
                INSERT INTO users (email, password_hash)
                SELECT 'hang-cho-' || i || '@example.com', 'x' FROM generate_series(1, :people) AS i
                RETURNING id
                """)
            .param("people", PEOPLE)
            .query(Long.class)
            .list();
    queues.setMaxInside(session, MAX_INSIDE);
  }

  @AfterEach
  void cleanUp() {
    jdbc.sql("UPDATE event_sessions SET max_inside = NULL").update();
    jdbc.sql(
            """
            UPDATE session_seats
            SET status = 'AVAILABLE', held_by = NULL, hold_expires_at = NULL, released_by = NULL,
                released_at = NULL, released_turn_ends_at = NULL
            """)
        .update();
    jdbc.sql("DELETE FROM users WHERE email LIKE 'hang-cho-%'").update();
  }

  @Test
  void neverLetsInMoreThanAllowedAndEveryoneGetsATurn() throws Exception {
    List<Long> outside = new ArrayList<>(users);
    int rounds = 0;
    while (!outside.isEmpty()) {
      Map<Long, Turn> turns = everyoneAsks(outside);
      List<Long> entered = outside.stream().filter(user -> turns.get(user).inside()).toList();

      assertThat(countInside()).isLessThanOrEqualTo(MAX_INSIDE);
      assertThat(entered).hasSizeLessThanOrEqualTo(MAX_INSIDE);
      // Hỏi cùng lúc thì người sau có thể hỏi trước khi người trước vào. Lần sau là tới lượt.
      outside.removeAll(entered);
      jdbc.sql(
              """
              UPDATE queue_entries SET admitted_until = statement_timestamp()
              WHERE admitted_until IS NOT NULL
              """)
          .update();
      assertThat(++rounds).isLessThan(PEOPLE);
    }
  }

  /** Người thứ hai hỏi đúng lúc người thứ nhất đã vào mà giao dịch chưa xong. */
  @Test
  void theNextPersonWaitsUntilTheOneAtTheDoorIsThrough() throws Exception {
    queues.setMaxInside(session, 1);
    try (var thread = Executors.newSingleThreadExecutor()) {
      Future<Turn> second =
          transactions.execute(status -> {
            assertThat(queues.join(session, users.get(0)).orElseThrow().inside()).isTrue();
            var answer = thread.submit(() -> queues.join(session, users.get(1)).orElseThrow());
            assertThatThrownBy(() -> answer.get(1, TimeUnit.SECONDS))
                .isInstanceOf(TimeoutException.class);
            return answer;
          });
      assertThat(second.get(10, TimeUnit.SECONDS)).isEqualTo(new Turn(false, 0, null));
    }
  }

  @Test
  void onlyThoseInsideCanHoldSeats() throws Exception {
    everyoneAsks(users);

    List<Callable<Boolean>> requests = new ArrayList<>();
    for (int i = 0; i < PEOPLE; i++) {
      long user = users.get(i);
      // Phòng 150 ghế: có người giành nhau, nhưng ai ở ngoài thì chưa được giành.
      Set<Long> seat = Set.of(seats.get(i % seats.size()));
      requests.add(() -> {
        try {
          holds.hold(session, user, seat);
          return true;
        } catch (MustQueueException e) {
          return false;
        }
      });
    }

    long inside = countInside();
    assertThat(inside).isPositive();
    assertThat(race(requests).stream().filter(isHolding -> isHolding)).hasSize((int) inside);
  }

  private Map<Long, Turn> everyoneAsks(List<Long> people) throws Exception {
    List<Callable<Turn>> requests = new ArrayList<>();
    for (long user : people) requests.add(() -> queues.join(session, user).orElseThrow());
    List<Turn> answers = race(requests);
    Map<Long, Turn> turns = new HashMap<>();
    for (int i = 0; i < people.size(); i++) turns.put(people.get(i), answers.get(i));
    return turns;
  }

  private int countInside() {
    return jdbc.sql(
            """
            SELECT count(*) FROM queue_entries WHERE admitted_until > statement_timestamp()
            """)
        .query(Integer.class)
        .single();
  }
}
