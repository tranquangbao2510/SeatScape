package com.seatscape.event;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.jayway.jsonpath.JsonPath;
import com.seatscape.CsrfPair;
import com.seatscape.TestDatabase;
import com.seatscape.event.EventRepository.SeatPrice;
import com.seatscape.venue.LayoutConfig;
import com.seatscape.venue.RowEnds;
import com.seatscape.venue.VenueLayouts;
import com.seatscape.venue.VenueSeeder;
import java.io.UnsupportedEncodingException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MockMvcTester.MockMvcRequestBuilder;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

/** Ban tổ chức chỉnh sơ đồ sân. Sân thử có hai khu, mỗi khu hai hàng, mỗi hàng bốn ghế. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class SeatingPlanApiIntegrationTest {

  private static final String VENUE = "/api/admin/venues/outdoor-01/plan";
  private static final String FRONT = straight("Trước", 2, 4, 6);
  private static final String BACK = straight("Sau", 2, 4, 12);
  private static final String PRICES = "\"Trước\": 300000, \"Sau\": 200000";
  private static final String PLAN = plan(PRICES, FRONT, BACK);

  @Autowired MockMvcTester mvc;
  @Autowired EventRepository events;
  @Autowired HoldRepository holds;
  @Autowired VenueLayouts layouts;
  @Autowired VenueSeeder seeder;
  @Autowired JdbcClient jdbc;

  private long session;
  private long buyer;

  @BeforeEach
  void useASmallPlan() {
    assertThat(save(PLAN, false)).hasStatusOk();
    session =
        jdbc.sql(
                """
                SELECT min(s.id) FROM event_sessions s JOIN venues v ON v.id = s.venue_id
                WHERE v.code = 'outdoor-01'
                """)
            .query(Long.class)
            .single();
    buyer =
        jdbc.sql(
                "INSERT INTO users (email, password_hash) VALUES ('a@example.com', 'x') RETURNING id")
            .query(Long.class)
            .single();
  }

  @Test
  void onlyAdminsMayTouchPlans() {
    assertThat(mvc.get().uri(VENUE)).hasStatus(401);
    assertThat(mvc.get().uri(VENUE).with(user("khach").roles("USER"))).hasStatus(403);
    assertThat(body(mvc.post().uri(VENUE + "/preview"), PLAN).with(user("khach").roles("USER")))
        .hasStatus(403);
    assertThat(body(mvc.put().uri(VENUE), change(1, PLAN, false)).with(user("k").roles("USER")))
        .hasStatus(403);
  }

  @Test
  void onlyVenuesMeantForItCanBeEdited() {
    assertThat(admin(mvc.get().uri("/api/admin/venues")).exchange())
        .bodyJson()
        .extractingPath("$[*].code")
        .asArray()
        .containsExactly("outdoor-01");
    assertThat(admin(mvc.get().uri("/api/admin/venues/concert-01/plan"))).hasStatus(404);
    assertThat(
            admin(body(mvc.put().uri("/api/admin/venues/concert-01/plan"), change(1, PLAN, true))))
        .hasStatus(404);
  }

  @Test
  void savingAddsSeatsToUpcomingShowsAndKeepsTheOldOnes() {
    Map<String, Long> before = seatIds();
    int revision = revision();

    assertThat(save(plan("\"Trước\": 350000, \"Sau\": 200000", FRONT, straight("Sau", 3, 4, 12))))
        .hasStatusOk()
        .bodyJson()
        .extractingPath("$.revision")
        .isEqualTo(revision + 1);

    assertThat(seatIds()).hasSize(20).containsAllEntriesOf(before);
    assertThat(prices())
        .hasSize(20)
        .containsEntry("Trước A1", 350_000L)
        .containsEntry("Sau C4", 200_000L);
    assertThat(holds.findAvailability(session, null).orElseThrow().layoutRevision())
        .isEqualTo(revision + 1);
  }

  @Test
  void rememberWhichEndOfTheRowsIsBlocked() {
    String blocked = BACK.replace("\"OPEN\"", "\"LEFT_BLOCKED\"");
    // Sơ đồ lưu từ trước chưa có mục này.
    String unsaid = FRONT.replace(", \"rowEnds\": \"OPEN\"", "");
    assertThat(blocked).isNotEqualTo(BACK);
    assertThat(unsaid).isNotEqualTo(FRONT);

    assertThat(save(plan(PRICES, unsaid, blocked))).hasStatusOk();

    assertThat(layouts.findPlan("outdoor-01").orElseThrow().plan().sections())
        .extracting(LayoutConfig.Section::rowEnds)
        .containsExactly(RowEnds.OPEN, RowEnds.LEFT_BLOCKED);
  }

  @Test
  void removingFreeSeatsTakesThemOutOfUpcomingShows() {
    assertThat(save(plan("\"Trước\": 300000", FRONT))).hasStatusOk();

    assertThat(prices().keySet()).hasSize(8).allMatch(name -> name.startsWith("Trước"));
    assertThat(seatIds()).hasSize(8);
  }

  @Test
  void aSoldOrHeldSeatCannotBeRemoved() {
    long sold = seatIds().get("Sau B4");
    sell(sold);
    assertRejected(save(plan("\"Trước\": 300000", FRONT), true), "SEATS_LOST");
    // Đổi tên khu cũng là bỏ khu cũ.
    assertRejected(
        save(plan("\"Trước\": 300000, \"Cuối\": 200000", FRONT, straight("Cuối", 2, 4, 12)), true),
        "SEATS_LOST");

    hold(seatIds().get("Trước B1"), "10 minutes");
    assertRejected(save(plan(PRICES, straight("Trước", 1, 4, 6), BACK), true), "SEATS_LOST");
    assertThat(prices()).hasSize(16);

    // Đổi giá thì được, nhưng ghế đã bán giữ nguyên giá cũ.
    assertThat(save(plan("\"Trước\": 300000, \"Sau\": 990000", FRONT, BACK))).hasStatusOk();
    assertThat(seatIds()).containsEntry("Sau B4", sold);
    assertThat(prices()).containsEntry("Sau B4", 200_000L).containsEntry("Sau B3", 990_000L);
  }

  @Test
  void aHeldSeatKeepsItsPriceOnlyUntilItIsReleased() {
    long mine = seatIds().get("Sau B4");
    long expiring = seatIds().get("Sau B3");
    holds.hold(session, buyer, Set.of(mine, expiring));
    assertThat(save(plan("\"Trước\": 300000, \"Sau\": 990000", FRONT, BACK))).hasStatusOk();
    assertThat(prices()).containsEntry("Sau B4", 200_000L).containsEntry("Sau B3", 200_000L);

    hold(expiring, "-1 second");
    assertThat(prices()).containsEntry("Sau B4", 200_000L).containsEntry("Sau B3", 990_000L);

    // Gửi lại yêu cầu giữ thì ghế vẫn đang giữ không bị tăng giá.
    var again = holds.hold(session, buyer, Set.of(mine)).orElseThrow();
    assertThat(again.myHold().total()).isEqualTo(200_000L);
    holds.releaseAll(session, buyer);
    assertThat(prices()).containsEntry("Sau B4", 990_000L);

    // Người sau phải trả đúng giá đang niêm yết.
    var held = holds.hold(session, buyer, Set.of(mine)).orElseThrow();
    assertThat(held.myHold().total()).isEqualTo(990_000L);
  }

  @Test
  void anExpiredHoldDoesNotBlock() {
    hold(seatIds().get("Sau B4"), "-1 second");
    assertThat(save(plan("\"Trước\": 300000", FRONT))).hasStatusOk();
  }

  @Test
  void movingASoldSeatNeedsConsent() {
    long sold = seatIds().get("Sau B4");
    sell(sold);
    String wider = plan(PRICES, FRONT, straight("Sau", 2, 6, 12));

    var preview = assertThat(preview(wider)).hasStatusOk().bodyJson();
    preview.extractingPath("$.impact.lost").asArray().isEmpty();
    preview.extractingPath("$.impact.moved.length()").isEqualTo(1);
    preview.extractingPath("$.impact.moved[0].number").isEqualTo(4);
    preview.extractingPath("$.impact.moved[0].isSold").isEqualTo(true);
    assertRejected(save(wider, false), "SEATS_MOVED");
    assertThat(seatIds()).hasSize(16);

    assertThat(save(wider, true)).hasStatusOk();
    assertThat(seatIds()).hasSize(20).containsEntry("Sau B4", sold);
  }

  @Test
  void previewSavesNothing() {
    Map<String, Long> before = seatIds();
    int revision = revision();

    var preview = assertThat(preview(plan(PRICES, FRONT, straight("Sau", 3, 4, 12)))).bodyJson();
    preview.extractingPath("$.layout.outdoor").isEqualTo(true);
    preview.extractingPath("$.layout.seats.length()").isEqualTo(20);
    preview
        .extractingPath("$.layout.seats[?(@.id < 0)].row")
        .asArray()
        .containsExactly("C", "C", "C", "C");
    preview.extractingPath("$.layout.seats[0].id").isEqualTo(before.get("Trước A1").intValue());

    assertThat(seatIds()).isEqualTo(before);
    assertThat(revision()).isEqualTo(revision);
  }

  @Test
  void savingAnOldCopyIsRejected() {
    int old = revision();
    assertThat(save(plan("\"Trước\": 1, \"Sau\": 1", FRONT, BACK))).hasStatusOk();

    assertRejected(admin(body(mvc.put().uri(VENUE), change(old, PLAN, false))).exchange(), "STALE");
  }

  @Test
  void restartingKeepsTheSavedPlan() throws Exception {
    int revision = revision();
    seeder.load(new ClassPathResource("venues/outdoor-01.json"));

    assertThat(seatIds()).hasSize(16);
    assertThat(revision()).isEqualTo(revision);
  }

  @Test
  void ticketsOfPastShowsOutliveTheirSeats() {
    long sold = seatIds().get("Sau B4");
    sell(sold);
    jdbc.sql("UPDATE event_sessions SET starts_at = now() - interval '1 day' WHERE id = :id")
        .param("id", session)
        .update();

    assertThat(save(plan("\"Trước\": 300000", FRONT))).hasStatusOk();

    assertThat(seatIds()).hasSize(8);
    assertThat(events.findPrices(session)).hasSize(16);
    assertThat(
            jdbc.sql("SELECT row_label || seat_number FROM seats WHERE id = :id")
                .param("id", sold)
                .query(String.class)
                .single())
        .isEqualTo("B4");
    // Kê lại khu cũ thì dùng lại đúng ghế cũ.
    assertThat(save(PLAN)).hasStatusOk();
    assertThat(seatIds()).containsEntry("Sau B4", sold);
  }

  /** Vé huỷ rồi thì ghế trống, bỏ được. Nhưng người từng mua vẫn xem lại được là ghế nào. */
  @Test
  void aSeatWhoseTicketWasCancelledCanBeRemoved() {
    long seat = seatIds().get("Sau B4");
    sell(seat);
    jdbc.sql(
            """
            INSERT INTO tickets (order_id, session_id, seat_id, price)
            SELECT order_id, session_id, seat_id, price FROM session_seats WHERE status = 'SOLD'
            """)
        .update();
    assertRejected(save(plan("\"Trước\": 300000", FRONT)), "SEATS_LOST");

    jdbc.sql("UPDATE tickets SET status = 'CANCELLED', cancelled_at = now(), cancelled_by = :user")
        .param("user", buyer)
        .update();
    jdbc.sql("UPDATE session_seats SET status = 'AVAILABLE', order_id = NULL WHERE seat_id = :seat")
        .param("seat", seat)
        .update();
    assertThat(save(plan("\"Trước\": 300000", FRONT))).hasStatusOk();

    assertThat(seatIds()).hasSize(8);
    assertThat(events.findPrices(session)).hasSize(8);
    assertThat(
            jdbc.sql(
                    """
                    SELECT row_label || seat_number FROM tickets JOIN seats ON seats.id = seat_id
                    """)
                .query(String.class)
                .single())
        .isEqualTo("B4");
  }

  /** Suất đang diễn thì khách còn đang ngồi, chưa được bỏ ghế của họ. */
  @Test
  void aShowInProgressStillProtectsItsSeats() {
    sell(seatIds().get("Sau B4"));
    jdbc.sql("UPDATE event_sessions SET starts_at = now() - interval '5 minutes' WHERE id = :id")
        .param("id", session)
        .update();

    assertRejected(save(plan("\"Trước\": 300000", FRONT)), "SEATS_LOST");
  }

  @ParameterizedTest
  @CsvSource(
      delimiter = '|',
      value = {
        "\"firstRowZ\": 12     | \"firstRowZ\": 6.2    | chồng lên nhau",
        "\"firstRowZ\": 6      | \"firstRowZ\": 1.5    | cách sân khấu chưa tới 2 m",
        "\"firstRowZ\": 12     | \"firstRowZ\": 120    | cách sân khấu hơn 100 m",
        "\"rows\": 2           | \"rows\": 0           | rows phải từ 1",
        "\"rows\": 2           | \"rows\": 2.5         | Dữ liệu gửi lên bị sai",
        "\"rowDepth\": 1       | \"rowDepth\": 0.9    | cách hàng ít nhất 0,95 m",
        "\"aisleWidth\": 1.2   | \"aisleWidth\": 1    | lối đi phải rộng ít nhất 1,1 m",
        "\"rowEnds\": \"OPEN\"  | \"rowEnds\": \"UP\"   | Dữ liệu gửi lên bị sai",
        "FOLDING               | ARENA                 | ghế gấp",
        "\"code\": \"Sau\"     | \"code\": \"Trước\"   | đúng một giá vé",
        "\"Sau\": 200000       | \"Sau\": -1           | Giá vé phải từ 0",
        "\"rows\": 2, \"seatsPerRow\": 4 | \"rows\": 90, \"seatsPerRow\": 100 | tối đa là 3000",
      })
  void explainsWhyAPlanIsImpossible(String target, String replacement, String reason) {
    assertThat(PLAN).contains(target);
    String broken = PLAN.replace(target, replacement);
    for (MvcTestResult result : List.of(preview(broken), save(broken))) {
      assertThat(result)
          .hasStatus(400)
          .bodyJson()
          .extractingPath("$.detail")
          .asString()
          .contains(reason);
    }
  }

  private static String straight(String code, int rows, int seatsPerRow, int firstRowZ) {
    return """
    {"code": "%s", "shape": "STRAIGHT", "seatType": "FOLDING", "rows": %d, "seatsPerRow": %d,
     "firstRowY": 0, "firstRowZ": %d, "centerX": 0, "rowDepth": 1, "riserHeight": 0,
     "seatSpacing": 0.6, "aislesAfterSeat": [], "aisleWidth": 1.2, "rowEnds": "OPEN"}
    """
        .formatted(code, rows, seatsPerRow, firstRowZ);
  }

  private static String plan(String prices, String... sections) {
    return "{\"sections\": [%s], \"prices\": {%s}}".formatted(String.join(",", sections), prices);
  }

  private static String change(int revision, String plan, boolean allowsMoving) {
    return "{\"revision\": %d, \"plan\": %s, \"allowsMoving\": %s}"
        .formatted(revision, plan, allowsMoving);
  }

  private MvcTestResult save(String plan) {
    return save(plan, false);
  }

  private MvcTestResult save(String plan, boolean allowsMoving) {
    return admin(body(mvc.put().uri(VENUE), change(revision(), plan, allowsMoving))).exchange();
  }

  private MvcTestResult preview(String plan) {
    return admin(body(mvc.post().uri(VENUE + "/preview"), plan)).exchange();
  }

  private static MockMvcRequestBuilder body(MockMvcRequestBuilder request, String json) {
    return request.contentType(MediaType.APPLICATION_JSON).content(json).with(CsrfPair.csrf());
  }

  private static MockMvcRequestBuilder admin(MockMvcRequestBuilder request) {
    return request.with(user("quan-tri").roles("ADMIN"));
  }

  private static void assertRejected(MvcTestResult result, String reason) {
    assertThat(result).hasStatus(409).bodyJson().extractingPath("$.reason").isEqualTo(reason);
  }

  private int revision() {
    return jdbc.sql("SELECT layout_revision FROM venues WHERE code = 'outdoor-01'")
        .query(Integer.class)
        .single();
  }

  /** Đọc qua API, y như trang chọn ghế thấy. Khoá là tên ghế, như "Sau B4". */
  private Map<String, Long> seatIds() {
    try {
      String json =
          mvc.get()
              .uri("/api/venues/outdoor-01/layout")
              .exchange()
              .getResponse()
              .getContentAsString(StandardCharsets.UTF_8);
      List<Map<String, Object>> seats = JsonPath.read(json, "$.seats");
      return seats.stream()
          .collect(
              Collectors.toMap(
                  seat ->
                      "%s %s%s".formatted(seat.get("section"), seat.get("row"), seat.get("number")),
                  seat -> ((Number) seat.get("id")).longValue()));
    } catch (UnsupportedEncodingException e) {
      throw new IllegalStateException(e);
    }
  }

  private Map<String, Long> prices() {
    Map<Long, Long> prices =
        events.findPrices(session).stream()
            .collect(Collectors.toMap(SeatPrice::seatId, SeatPrice::price));
    Map<String, Long> ids = seatIds();
    assertThat(prices.keySet()).containsExactlyInAnyOrderElementsOf(ids.values());
    return ids.entrySet().stream()
        .collect(Collectors.toMap(Map.Entry::getKey, entry -> prices.get(entry.getValue())));
  }

  private void hold(long seat, String timeLeft) {
    jdbc.sql(
            """
            UPDATE session_seats
            SET status = 'HELD', held_by = :user,
                hold_expires_at = statement_timestamp() + :left::interval
            WHERE session_id = :session AND seat_id = :seat
            """)
        .param("user", buyer)
        .param("left", timeLeft)
        .param("session", session)
        .param("seat", seat)
        .update();
  }

  private void sell(long seat) {
    jdbc.sql(
            """
            WITH o AS (
              INSERT INTO orders (user_id, session_id, seat_ids, status, total, idempotency_key)
              VALUES (:user, :session, ARRAY[:seat], 'PAID', 200000, 'k') RETURNING id)
            UPDATE session_seats SET status = 'SOLD', order_id = (SELECT id FROM o)
            WHERE session_id = :session AND seat_id = :seat
            """)
        .param("user", buyer)
        .param("session", session)
        .param("seat", seat)
        .update();
  }
}
