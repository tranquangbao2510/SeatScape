package com.seatscape.advisor;

import static com.seatscape.CsrfPair.csrf;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.seatscape.TestDatabase;
import com.seatscape.account.LoggedInUser;
import com.seatscape.event.HoldRepository;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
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
import tools.jackson.databind.json.JsonMapper;

/** Hai phòng mẫu thật, giá thật. Trong test này AI luôn tắt. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class AdvisorApiIntegrationTest {

  @Autowired MockMvcTester mvc;
  @Autowired AdvisorRepository repository;
  @Autowired HoldRepository holds;
  @Autowired JdbcClient jdbc;
  @Autowired JsonMapper json;
  @Autowired UserDetailsService accounts;

  private LoggedInUser an;
  private long cinema;
  private long concert;
  private int guests;

  @BeforeEach
  void findSessions() {
    jdbc.sql(
            "INSERT INTO users (email, password_hash, role) VALUES ('an@example.com', 'x', 'USER')")
        .update();
    an = (LoggedInUser) accounts.loadUserByUsername("an@example.com");
    cinema = sessionIn("cinema-01");
    concert = sessionIn("concert-01");
  }

  private long sessionIn(String venue) {
    return jdbc.sql(
            """
            SELECT min(s.id) FROM event_sessions s JOIN venues v ON v.id = s.venue_id
            WHERE v.code = :venue
            """)
        .param("venue", venue)
        .query(Long.class)
        .single();
  }

  @Test
  void aGuestGetsAdviceWithoutAi() {
    var response = recommend(cinema, null, wishes(4, null, null, true));

    assertThat(response).hasStatusOk();
    SeatAdvice advice = read(response);
    assertThat(advice.problem()).isNull();
    assertThat(advice.options()).hasSize(3).allMatch(SeatAdvice.Option::together);
    // F8 và G8 cùng được 100 điểm, bằng nhau thì lấy hàng trước. Cả hai nằm giữa đoạn ghế 5 đến 11.
    assertThat(names(cinema, advice.options().getFirst().seatIds())).contains("F8");
  }

  /** Bán dần các ghế vừa được gợi ý cho tới khi hết phòng: không lần nào gợi ý lại ghế đã bán. */
  @Test
  void neverRecommendsASoldOrHeldSeat() {
    jdbc.sql(
            """
            INSERT INTO orders (user_id, session_id, status, total, idempotency_key, seat_ids)
            VALUES (:user, :session, 'PAID', 0, 'test', '{1}')
            """)
        .param("user", an.getId())
        .param("session", cinema)
        .update();
    int rounds = 0;
    while (true) {
      SeatAdvice advice = read(recommend(cinema, null, wishes(3, null, null, false)));
      if (advice.options().isEmpty()) {
        assertThat(advice.problem().freeSeats()).isLessThan(3);
        break;
      }
      for (SeatAdvice.Option option : advice.options()) {
        assertThat(freeAmong(option.seatIds())).isEqualTo(3);
      }
      sell(advice.options().getFirst().seatIds());
      rounds++;
    }
    assertThat(rounds).isEqualTo(150 / 3);
  }

  @Test
  void seatsHeldByOthersAreOutButMyOwnAreIn() {
    List<Long> best =
        read(recommend(cinema, an, wishes(4, null, null, true))).options().getFirst().seatIds();
    holds.hold(cinema, an.getId(), Set.copyOf(best));

    var forMe = read(recommend(cinema, an, wishes(4, null, null, true)));
    var forOthers = read(recommend(cinema, null, wishes(4, null, null, true)));

    assertThat(forMe.options().getFirst().seatIds()).isEqualTo(best);
    assertThat(forOthers.options())
        .flatExtracting(SeatAdvice.Option::seatIds)
        .doesNotContainAnyElementsOf(best);
  }

  @Test
  void doesNotRecommendSeatsTheBuyerCannotHoldAgainYet() {
    String wishes = wishes(4, null, null, true);
    List<Long> best = read(recommend(cinema, an, wishes)).options().getFirst().seatIds();
    holds.hold(cinema, an.getId(), Set.copyOf(best));
    expireHolds("1 second");

    assertThat(read(recommend(cinema, an, wishes)).options())
        .isNotEmpty()
        .flatExtracting(SeatAdvice.Option::seatIds)
        .doesNotContainAnyElementsOf(best);
    // Chỉ riêng người vừa giữ phải chờ.
    assertThat(read(recommend(cinema, null, wishes)).options().getFirst().seatIds())
        .isEqualTo(best);

    // Lấy ghế khác thì lượt cũ được chép sang chỗ khác, vẫn phải chờ.
    long other = read(recommend(cinema, an, wishes)).options().getFirst().seatIds().getFirst();
    holds.hold(cinema, an.getId(), Set.of(other));
    assertThat(read(recommend(cinema, an, wishes)).options())
        .flatExtracting(SeatAdvice.Option::seatIds)
        .doesNotContainAnyElementsOf(best);
    holds.releaseAll(cinema, an.getId());

    jdbc.sql("UPDATE session_seats SET released_at = released_at - interval '61 seconds'").update();
    assertThat(read(recommend(cinema, an, wishes)).options().getFirst().seatIds()).isEqualTo(best);
  }

  private void expireHolds(String ago) {
    jdbc.sql(
            """
            UPDATE session_seats
            SET hold_expires_at = statement_timestamp() - :ago::interval
            WHERE held_by = :user
            """)
        .param("ago", ago)
        .param("user", an.getId())
        .update();
  }

  @Test
  void neverGoesOverBudgetInTheConcertHall() {
    for (long budget = 400_000; budget <= 8_000_000; budget += 400_000) {
      for (String scope : List.of("TOTAL", "PER_TICKET")) {
        SeatAdvice advice = read(recommend(concert, null, wishes(4, budget, scope, true)));
        // Ghế rẻ nhất 450.000 đồng.
        assertThat(advice.options().isEmpty())
            .isEqualTo(budget < (scope.equals("TOTAL") ? 4 * 450_000 : 450_000));
        for (SeatAdvice.Option option : advice.options()) {
          assertThat(option.seatIds()).hasSize(4);
          List<Long> prices =
              jdbc.sql(
                      """
                      SELECT price FROM session_seats
                      WHERE session_id = :session AND seat_id = ANY(:ids)
                      """)
                  .param("session", concert)
                  .param("ids", option.seatIds().toArray(Long[]::new))
                  .query(Long.class)
                  .list();
          long total = prices.stream().mapToLong(Long::longValue).sum();
          assertThat(option.total()).isEqualTo(total);
          long cost = scope.equals("TOTAL") ? total : Collections.max(prices);
          assertThat(cost).isLessThanOrEqualTo(budget);
        }
      }
    }
  }

  @Test
  void explainsWhatBlocksTheRequest() {
    // Ghế concert rẻ nhất 450.000 đồng.
    SeatAdvice advice = read(recommend(concert, null, wishes(4, 1_000_000L, "TOTAL", true)));

    assertThat(advice.options()).isEmpty();
    assertThat(advice.problem().blocker()).isEqualTo(SeatAdvice.Blocker.BUDGET);
    assertThat(advice.problem().budgetNeeded()).isEqualTo(1_800_000);
  }

  @Test
  void eightPeopleDoNotFitBetweenTheAislesOfTheCinema() {
    SeatAdvice together = read(recommend(cinema, null, wishes(8, null, null, true)));
    assertThat(together.problem().blocker()).isEqualTo(SeatAdvice.Blocker.NOT_TOGETHER);
    assertThat(together.problem().longestRun()).isEqualTo(7);

    assertThat(read(recommend(cinema, null, wishes(8, null, null, false))).options()).isNotEmpty();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{}",
        "{'partySize': 0, 'mustSitTogether': true, 'distancePreference': 'ANY', 'priorities': []}",
        "{'partySize': 9, 'mustSitTogether': true, 'distancePreference': 'ANY', 'priorities': []}",
        "{'partySize': 2, 'budget': -1, 'budgetScope': 'TOTAL', 'mustSitTogether': true,"
            + " 'distancePreference': 'ANY', 'priorities': []}",
        "{'partySize': 2, 'budget': 500000, 'budgetScope': 'UNKNOWN', 'mustSitTogether': true,"
            + " 'distancePreference': 'ANY', 'priorities': []}",
        "{'partySize': 2, 'budget': 500000, 'mustSitTogether': true,"
            + " 'distancePreference': 'ANY', 'priorities': []}",
        "{'partySize': 2, 'mustSitTogether': true, 'distancePreference': 'CLOSE',"
            + " 'priorities': []}",
        "{'partySize': 2, 'mustSitTogether': true, 'distancePreference': 'ANY',"
            + " 'priorities': [null]}",
        "{'partySize': 2, 'mustSitTogether': true, 'distancePreference': 0, 'priorities': []}",
      })
  void refusesWishesThatMakeNoSense(String wishes) {
    assertThat(recommend(cinema, null, wishes.replace('\'', '"'))).hasStatus(400);
  }

  @Test
  void refusesUnknownOrClosedSessions() {
    assertThat(recommend(-1, null, wishes(2, null, null, true))).hasStatus(404);

    jdbc.sql("UPDATE event_sessions SET status = 'CANCELLED' WHERE id = :id")
        .param("id", cinema)
        .update();
    assertThat(recommend(cinema, null, wishes(2, null, null, true))).hasStatus(410);
  }

  @Test
  void limitsHowOftenEachPersonSearches() {
    String wishes = wishes(2, null, null, true);
    for (int i = 0; i < 30; i++) {
      assertThat(recommend(cinema, null, "10.0.0.1", wishes)).hasStatusOk();
    }

    var refused = recommend(cinema, null, "10.0.0.1", wishes);
    assertThat(refused).hasStatus(429);
    assertThat(Integer.parseInt(refused.getResponse().getHeader("Retry-After"))).isBetween(1, 60);
    // Người đã đăng nhập được đếm riêng, không dính tới khách cùng mạng.
    assertThat(recommend(cinema, an, "10.0.0.1", wishes)).hasStatusOk();
    assertThat(recommend(cinema, null, "10.0.0.2", wishes)).hasStatusOk();
  }

  @Test
  void saysThatTextIsNotUnderstoodWhileAiIsOff() {
    assertThat(mvc.get().uri("/api/advisor"))
        .hasStatusOk()
        .bodyJson()
        .extractingPath("$.understandsText")
        .isEqualTo(false);
    assertThat(parse("{\"text\": \"4 người, tổng 2 triệu\"}")).hasStatus(503);
  }

  @Test
  void refusesEmptyOrVeryLongSentences() {
    assertThat(parse("{\"text\": \"  \"}")).hasStatus(400);
    assertThat(parse("{\"text\": \"%s\"}".formatted("a".repeat(501)))).hasStatus(400);
  }

  private MvcTestResult parse(String body) {
    return mvc.post()
        .uri("/api/advisor/parse")
        .with(csrf())
        .contentType(MediaType.APPLICATION_JSON)
        .content(body)
        .exchange();
  }

  /** Mỗi lần là một khách ở địa chỉ khác, để các test không đụng giới hạn số lần tìm. */
  private MvcTestResult recommend(long session, LoggedInUser user, String wishes) {
    return recommend(session, user, "khách " + guests++, wishes);
  }

  private MvcTestResult recommend(long session, LoggedInUser user, String address, String wishes) {
    var request =
        mvc.post()
            .uri("/api/sessions/%d/recommendations".formatted(session))
            .with(csrf())
            .with(sent -> {
              sent.setRemoteAddr(address);
              return sent;
            })
            .contentType(MediaType.APPLICATION_JSON)
            .content(wishes);
    return (user == null ? request : request.with(user(user))).exchange();
  }

  private String wishes(int partySize, Long budget, String scope, boolean together) {
    return """
    {"partySize": %d, "budget": %d, "budgetScope": %s, "mustSitTogether": %s,
     "distancePreference": "ANY", "priorities": []}
    """
        .formatted(partySize, budget, scope == null ? null : '"' + scope + '"', together);
  }

  private SeatAdvice read(MvcTestResult response) {
    assertThat(response).hasStatusOk();
    return json.readValue(response.getResponse().getContentAsByteArray(), SeatAdvice.class);
  }

  private List<String> names(long session, List<Long> seatIds) {
    return repository.findSeats(session).stream()
        .filter(seat -> seatIds.contains(seat.id()))
        .map(seat -> seat.row() + seat.number())
        .toList();
  }

  private int freeAmong(List<Long> seatIds) {
    return jdbc.sql(
            """
            SELECT count(*) FROM session_seat_states
            WHERE session_id = :session AND seat_id = ANY(:ids) AND status = 'AVAILABLE'
            """)
        .param("session", cinema)
        .param("ids", seatIds.toArray(Long[]::new))
        .query(Integer.class)
        .single();
  }

  private void sell(List<Long> seatIds) {
    jdbc.sql(
            """
            UPDATE session_seats
            SET status = 'SOLD', order_id = (SELECT id FROM orders WHERE idempotency_key = 'test')
            WHERE session_id = :session AND seat_id = ANY(:ids)
            """)
        .param("session", cinema)
        .param("ids", seatIds.toArray(Long[]::new))
        .update();
  }
}
