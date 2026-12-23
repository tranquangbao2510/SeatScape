package com.seatscape.event;

import static com.seatscape.CsrfPair.csrf;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.seatscape.TestDatabase;
import com.seatscape.account.LoggedInUser;
import com.seatscape.event.EventRepository.SeatPrice;
import com.seatscape.event.HoldRepository.Availability;
import java.time.OffsetDateTime;
import java.util.List;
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

/** Từng người một. Nhiều người cùng lúc thì xem {@link HoldConcurrencyTest}. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class HoldApiIntegrationTest {

  private static final long TEN_MINUTES = 600_000;

  /** Máy chậm thì từ lúc giữ tới lúc xem lại mất một lúc. */
  private static final long SLACK = 20_000;

  @Autowired MockMvcTester mvc;
  @Autowired EventRepository events;
  @Autowired HoldRepository holds;
  @Autowired JdbcClient jdbc;
  @Autowired UserDetailsService accounts;

  private LoggedInUser an;
  private LoggedInUser binh;
  private long session;
  private List<SeatPrice> prices;
  private List<Long> seats;

  @BeforeEach
  void createUsers() {
    an = createUser("an@example.com");
    binh = createUser("binh@example.com");
    session = jdbc.sql("SELECT min(id) FROM event_sessions").query(Long.class).single();
    prices = events.findPrices(session);
    seats = prices.stream().map(SeatPrice::seatId).toList();
  }

  @Test
  void holdsAGroupOfSeatsForTenMinutes() {
    var response = hold(an, seats.get(0), seats.get(1));

    assertThat(response).hasStatusOk();
    var body = assertThat(response).bodyJson();
    body.extractingPath("$.onSale").isEqualTo(true);
    body.extractingPath("$.maxSeats").isEqualTo(8);
    body.extractingPath("$.held.length()").isEqualTo(0);
    body.extractingPath("$.myHold.seatIds.length()").isEqualTo(2);
    assertThat(seenBy(an).myHold().msLeft()).isBetween(TEN_MINUTES - SLACK, TEN_MINUTES);
    body.extractingPath("$.myHold.total")
        .isEqualTo((int) (prices.get(0).price() + prices.get(1).price()));
  }

  @Test
  void othersSeeTheSeatsAsHeldButNotByWhom() {
    hold(an, seats.get(0));

    assertThat(seenBy(an).held()).isEmpty();
    for (Availability seen :
        List.of(seenBy(binh), holds.findAvailability(session, null).orElseThrow())) {
      assertThat(seen.held()).containsExactly(seats.get(0));
      assertThat(seen.myHold()).isNull();
    }
    assertThat(mvc.get().uri("/api/sessions/%d/availability".formatted(session)))
        .hasStatusOk()
        .bodyText()
        .doesNotContain("an@example.com");
  }

  @Test
  void aGroupWithOneTakenSeatGetsNothing() {
    hold(an, seats.get(1));
    sell(seats.get(2));

    var response = hold(binh, seats.get(0), seats.get(1), seats.get(2), seats.get(3));

    assertThat(response).hasStatus(409);
    assertThat(response)
        .bodyJson()
        .extractingPath("$.seatIds")
        .convertTo(Long[].class)
        .isEqualTo(new Long[] {seats.get(1), seats.get(2)});
    assertThat(seenBy(binh).myHold()).isNull();
    assertThat(seenBy(an).myHold().seatIds()).containsExactly(seats.get(1));
  }

  @Test
  void changingSeatsKeepsTheRemainingTimeAndFreesTheOldSeats() {
    hold(an, seats.get(0), seats.get(1));
    expireIn(an, "3 minutes");

    assertThat(hold(an, seats.get(1), seats.get(2))).hasStatusOk();

    assertThat(seenBy(an).myHold().seatIds()).containsExactly(seats.get(1), seats.get(2));
    assertThat(seenBy(an).myHold().msLeft()).isBetween(180_000 - SLACK, 180_000L);
    assertThat(hold(binh, seats.get(0))).hasStatusOk();
  }

  @Test
  void aFailedChangeKeepsTheOldSeats() {
    hold(an, seats.get(0));
    hold(binh, seats.get(1));

    assertThat(hold(an, seats.get(1), seats.get(2))).hasStatus(409);

    assertThat(seenBy(an).myHold().seatIds()).containsExactly(seats.get(0));
    assertThat(seenBy(binh).held()).containsExactly(seats.get(0));
  }

  @Test
  void holdingTheSameSeatsAgainChangesNothing() {
    hold(an, seats.get(0));
    expireIn(an, "3 minutes");
    OffsetDateTime before = expiryOf(an);

    assertThat(hold(an, seats.get(0))).hasStatusOk();

    assertThat(expiryOf(an)).isEqualTo(before);
    assertThat(seenBy(an).myHold().seatIds()).containsExactly(seats.get(0));
  }

  @Test
  void anExpiredHoldCanBeTakenByAnyone() {
    hold(an, seats.get(0), seats.get(1), seats.get(2));
    expireIn(an, "0 minutes");
    assertThat(seenBy(an).myHold()).isNull();

    assertThat(hold(binh, seats.get(0))).hasStatusOk();
    // Người giữ mới không dính gì tới lượt của người cũ.
    assertThat(seenBy(binh).myHold().msLeft()).isBetween(TEN_MINUTES - SLACK, TEN_MINUTES);
    assertThat(hold(an, seats.get(0), seats.get(1)))
        .bodyJson()
        .extractingPath("$.seatIds")
        .convertTo(Long[].class)
        .isEqualTo(new Long[] {seats.get(0)});
  }

  @Test
  void releasingAndHoldingAgainContinuesTheSameTurn() {
    hold(an, seats.get(0), seats.get(1));
    expireIn(an, "3 minutes");
    release(an);

    // Kèm thêm ghế mới cũng không kéo dài được.
    assertThat(hold(an, seats.get(1), seats.get(2))).hasStatusOk();
    assertThat(seenBy(an).myHold().msLeft()).isBetween(180_000 - SLACK, 180_000L);

    // Giữ ghế khác trước rồi mới đổi về ghế cũ cũng vậy.
    release(an);
    hold(an, seats.get(5));
    assertThat(seenBy(an).myHold().msLeft()).isBetween(TEN_MINUTES - SLACK, TEN_MINUTES);
    hold(an, seats.get(0));
    assertThat(seenBy(an).myHold().msLeft()).isBetween(180_000 - SLACK, 180_000L);
  }

  @Test
  void aSeatLeftFreeForAMinuteGetsANewTurn() {
    hold(an, seats.get(0));
    expireIn(an, "3 minutes");
    release(an);
    jdbc.sql("UPDATE session_seats SET released_at = released_at - interval '61 seconds'").update();

    assertThat(hold(an, seats.get(0))).hasStatusOk();
    assertThat(seenBy(an).myHold().msLeft()).isBetween(TEN_MINUTES - SLACK, TEN_MINUTES);
  }

  @Test
  void aSeatHeldByTheBuyerUntilTimeRanOutMustRestFirst() {
    hold(an, seats.get(0), seats.get(1));
    expireIn(an, "0 minutes");

    var tooSoon = hold(an, seats.get(1), seats.get(2));

    assertThat(tooSoon).hasStatus(409);
    assertThat(tooSoon)
        .bodyJson()
        .extractingPath("$.restingSeatIds")
        .convertTo(Long[].class)
        .isEqualTo(new Long[] {seats.get(1)});
    assertThat(Integer.parseInt(tooSoon.getResponse().getHeader("Retry-After"))).isBetween(40, 60);
    assertThat(seenBy(an).myHold()).isNull();

    // Ghế khác thì giữ được ngay, và lượt cũ không ảnh hưởng gì.
    assertThat(hold(an, seats.get(2))).hasStatusOk();
    assertThat(seenBy(an).myHold().msLeft()).isBetween(TEN_MINUTES - SLACK, TEN_MINUTES);
    // Lấy ghế khác rồi vẫn chưa quay lại ghế cũ được, và ghế đang giữ không mất.
    assertThat(hold(an, seats.get(0))).hasStatus(409);
    assertThat(seenBy(an).myHold().seatIds()).containsExactly(seats.get(2));
  }

  @Test
  void aTurnThatRanOutOverAMinuteAgoIsForgotten() {
    hold(an, seats.get(0));
    expireIn(an, "-61 seconds");

    assertThat(hold(an, seats.get(0))).hasStatusOk();
    assertThat(seenBy(an).myHold().msLeft()).isBetween(TEN_MINUTES - SLACK, TEN_MINUTES);
  }

  @Test
  void releasingJustBeforeTheEndDoesNotSkipTheRest() {
    hold(an, seats.get(0));
    expireIn(an, "3 minutes");
    release(an);
    // Bỏ giữ 30 giây trước, và lượt đó hết giờ 10 giây trước.
    jdbc.sql(
            """
            UPDATE session_seats
            SET released_at = statement_timestamp() - interval '30 seconds',
                released_turn_ends_at = statement_timestamp() - interval '10 seconds'
            WHERE released_by = :user
            """)
        .param("user", an.getId())
        .update();

    assertThat(hold(an, seats.get(0))).hasStatus(409);
    assertThat(hold(binh, seats.get(0))).hasStatusOk();
    release(binh);
    // Đã qua tay người khác thì lượt cũ không còn tính nữa.
    assertThat(hold(an, seats.get(0))).hasStatusOk();
    assertThat(seenBy(an).myHold().msLeft()).isBetween(TEN_MINUTES - SLACK, TEN_MINUTES);
  }

  @Test
  void releasingFreesOnlyMySeats() {
    hold(an, seats.get(0), seats.get(1));
    hold(binh, seats.get(2));

    assertThat(release(an)).hasStatusOk();
    assertThat(seenBy(an).myHold()).isNull();
    assertThat(seenBy(an).held()).containsExactly(seats.get(2));
  }

  @Test
  void holdsInDifferentSessionsAreSeparate() {
    long other = jdbc.sql("SELECT max(id) FROM event_sessions").query(Long.class).single();
    hold(an, seats.get(0));

    assertThat(holds.findAvailability(other, an.getId()).orElseThrow().myHold()).isNull();
    holds.releaseAll(other, an.getId());
    assertThat(seenBy(an).myHold()).isNotNull();
  }

  @Test
  void rejectsBadRequests() {
    long otherVenue =
        jdbc.sql(
                """
                SELECT min(id) FROM seats
                WHERE venue_id <> (SELECT venue_id FROM event_sessions WHERE id = :id)
                """)
            .param("id", session)
            .query(Long.class)
            .single();

    assertThat(hold(an)).hasStatus(400);
    assertThat(hold(an, seats.subList(0, 9).toArray(Long[]::new))).hasStatus(400);
    assertThat(hold(an, seats.get(0), otherVenue)).hasStatus(400);
    assertThat(post(an, session, "{}")).hasStatus(400);
    assertThat(post(an, session, "{\"seatIds\": [null]}")).hasStatus(400);
    assertThat(post(an, session, "{\"seatIds\": [%d.9]}".formatted(seats.get(0)))).hasStatus(400);
    assertThat(post(an, 0, "{\"seatIds\": [1]}")).hasStatus(404);
    assertThat(seenBy(an).myHold()).isNull();
    assertThat(hold(an, seats.subList(0, 8).toArray(Long[]::new))).hasStatusOk();
  }

  @Test
  void guestsCannotHold() {
    var request = mvc.post().uri("/api/sessions/%d/holds".formatted(session)).with(csrf());
    assertThat(
            request
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"seatIds\": [%d]}".formatted(seats.get(0))))
        .hasStatus(401);
  }

  @Test
  void aSessionThatHasStartedCannotBeHeldButCanBeReleased() {
    hold(an, seats.get(0));
    jdbc.sql("UPDATE event_sessions SET starts_at = now() - interval '1 minute' WHERE id = :id")
        .param("id", session)
        .update();

    assertThat(hold(binh, seats.get(1))).hasStatus(410);
    assertThat(seenBy(an).onSale()).isFalse();
    assertThat(holds.releaseAll(session, an.getId()).orElseThrow().myHold()).isNull();
  }

  private MvcTestResult hold(LoggedInUser user, Long... seatIds) {
    return post(user, session, "{\"seatIds\": %s}".formatted(List.of(seatIds)));
  }

  private MvcTestResult post(LoggedInUser user, long sessionId, String body) {
    return mvc.post()
        .uri("/api/sessions/%d/holds".formatted(sessionId))
        .with(user(user))
        .with(csrf())
        .contentType(MediaType.APPLICATION_JSON)
        .content(body)
        .exchange();
  }

  private MvcTestResult release(LoggedInUser user) {
    return mvc.delete()
        .uri("/api/sessions/%d/holds".formatted(session))
        .with(user(user))
        .with(csrf())
        .exchange();
  }

  private Availability seenBy(LoggedInUser user) {
    return holds.findAvailability(session, user.getId()).orElseThrow();
  }

  private void expireIn(LoggedInUser user, String interval) {
    jdbc.sql(
            """
            UPDATE session_seats SET hold_expires_at = statement_timestamp() + :interval::interval
            WHERE held_by = :user
            """)
        .param("interval", interval)
        .param("user", user.getId())
        .update();
  }

  private OffsetDateTime expiryOf(LoggedInUser user) {
    return jdbc.sql("SELECT hold_expires_at FROM session_seats WHERE held_by = :user")
        .param("user", user.getId())
        .query(OffsetDateTime.class)
        .single();
  }

  private void sell(long seat) {
    jdbc.sql(
            """
            WITH o AS (
              INSERT INTO orders (user_id, session_id, seat_ids, status, total, idempotency_key)
              VALUES (:user, :session, ARRAY[:seat], 'PAID', 50000, 'k') RETURNING id)
            UPDATE session_seats SET status = 'SOLD', order_id = (SELECT id FROM o)
            WHERE session_id = :session AND seat_id = :seat
            """)
        .param("user", an.getId())
        .param("session", session)
        .param("seat", seat)
        .update();
  }

  private LoggedInUser createUser(String email) {
    jdbc.sql("INSERT INTO users (email, password_hash) VALUES (:email, 'x')")
        .param("email", email)
        .update();
    return (LoggedInUser) accounts.loadUserByUsername(email);
  }
}
