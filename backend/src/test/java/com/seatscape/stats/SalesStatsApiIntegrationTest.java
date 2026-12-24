package com.seatscape.stats;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.seatscape.CancelledSession;
import com.seatscape.TestDatabase;
import com.seatscape.account.LoggedInUser;
import com.seatscape.stats.SalesStatsRepository.DaySales;
import com.seatscape.stats.SalesStatsRepository.SalesStats;
import com.seatscape.stats.SalesStatsRepository.SectionSales;
import com.seatscape.stats.SalesStatsRepository.SessionSales;
import com.seatscape.stats.SalesStatsRepository.When;
import java.io.ByteArrayInputStream;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import org.dhatim.fastexcel.reader.Cell;
import org.dhatim.fastexcel.reader.CellType;
import org.dhatim.fastexcel.reader.ReadableWorkbook;
import org.dhatim.fastexcel.reader.Row;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class SalesStatsApiIntegrationTest {

  private static final String CONCERT = "dem-nhac-song-ngam";
  private static final String MOVIE = "tiem-dong-ho-nguoc";

  @Autowired MockMvcTester mvc;
  @Autowired SalesStatsRepository stats;
  @Autowired JdbcClient jdbc;
  @Autowired UserDetailsService accounts;

  private long buyer;
  private long concert;
  private long movie;

  @BeforeEach
  void createBuyer() {
    buyer = createUser("an@example.com", "USER").getId();
    concert = eventId(CONCERT);
    movie = eventId(MOVIE);
  }

  @Test
  void nothingSoldYetIsAllZeros() {
    SalesStats all = find(null, null);

    assertThat(all.events()).hasSize(count("SELECT count(*) FROM events"));
    assertThat(all.sessions())
        .hasSize(count("SELECT count(*) FROM event_sessions"))
        .allSatisfy(session -> {
          assertThat(session.seats()).isPositive();
          assertThat(session.sold()).isZero();
          assertThat(session.revenue()).isZero();
        });
    assertThat(all.days()).hasSize(30).allMatch(day -> day.sold() == 0 && day.revenue() == 0);
  }

  @Test
  void addsUpSoldSeatsPerSessionSectionAndDay() {
    long session = sessionsOf(concert).getFirst();
    long floor = sell(session, "Sàn", 3);
    long balcony = sell(session, "Tầng 2", 2);

    SalesStats sales = find(concert, null);

    SessionSales first = sales.sessions().getFirst();
    assertThat(first.id()).isEqualTo(session);
    assertThat(first.sold()).isEqualTo(5);
    assertThat(first.revenue()).isEqualTo(floor + balcony);
    assertThat(sales.sessions().stream().skip(1)).allMatch(other -> other.sold() == 0);

    assertThat(sales.sections())
        .extracting(SectionSales::section)
        .containsExactly("Sàn", "Tầng 1", "Tầng 2");
    assertThat(sales.sections()).extracting(SectionSales::sold).containsExactly(3, 0, 2);
    assertThat(sales.sections())
        .extracting(SectionSales::revenue)
        .containsExactly(floor, 0L, balcony);

    DaySales today = sales.days().getLast();
    assertThat(today.date()).isEqualTo(LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")));
    assertThat(today.sold()).isEqualTo(5);
    assertThat(today.revenue()).isEqualTo(floor + balcony);
  }

  @Test
  void aSectionCountsItsSeatsOncePerSession() {
    SalesStats sales = find(concert, null);

    int seats = sales.sessions().stream().mapToInt(SessionSales::seats).sum();
    assertThat(sales.sessions()).hasSizeGreaterThan(1);
    assertThat(sales.sections().stream().mapToInt(SectionSales::seats).sum()).isEqualTo(seats);
  }

  @Test
  void heldSeatsAndFailedOrdersAreNotSales() {
    long session = sessionsOf(movie).getFirst();
    Long[] seats = freeSeats(session, "MAIN", 2);
    jdbc.sql(
            """
            UPDATE session_seats
            SET status = 'HELD', held_by = :user, hold_expires_at = now() + interval '5 minutes'
            WHERE session_id = :session AND seat_id = ANY(:seats)
            """)
        .param("user", buyer)
        .param("session", session)
        .param("seats", seats)
        .update();
    createOrder(session, seats, "FAILED", 200_000);

    SalesStats sales = find(movie, null);

    assertThat(sales.sessions()).allMatch(it -> it.sold() == 0 && it.revenue() == 0);
    assertThat(sales.days()).allMatch(day -> day.sold() == 0 && day.revenue() == 0);
  }

  @Test
  void filtersByEventAndByWhetherTheSessionHasStarted() {
    List<Long> ofConcert = sessionsOf(concert);
    long past = ofConcert.getFirst();
    long upcoming = ofConcert.getLast();
    long pastRevenue = sell(past, "Sàn", 1);
    long upcomingRevenue = sell(upcoming, "Tầng 1", 2);
    sell(sessionsOf(movie).getFirst(), "MAIN", 4);
    jdbc.sql("UPDATE event_sessions SET starts_at = now() - interval '1 minute' WHERE id = :id")
        .param("id", past)
        .update();

    SalesStats before = find(concert, When.PAST);
    assertThat(before.sessions()).extracting(SessionSales::id).containsExactly(past);
    assertThat(before.days().getLast().revenue()).isEqualTo(pastRevenue);

    SalesStats after = find(concert, When.UPCOMING);
    assertThat(after.sessions()).extracting(SessionSales::id).doesNotContain(past);
    assertThat(after.days().getLast().revenue()).isEqualTo(upcomingRevenue);

    assertThat(find(concert, null).days().getLast().sold()).isEqualTo(3);
    assertThat(find(null, null).days().getLast().sold()).isEqualTo(7);
    // Danh sách để chọn sự kiện thì không bị lọc theo.
    assertThat(before.events()).isEqualTo(find(null, null).events());
  }

  @Test
  void cancelledSessionsAreLeftOut() {
    long session = sessionsOf(concert).getFirst();
    sell(session, "Sàn", 2);
    CancelledSession.mark(jdbc, session);

    SalesStats sales = find(concert, null);

    assertThat(sales.sessions()).extracting(SessionSales::id).doesNotContain(session);
    assertThat(sales.sections()).allMatch(section -> section.sold() == 0);
    assertThat(sales.days()).allMatch(day -> day.sold() == 0);
  }

  /** 23:59 hôm qua ở Việt Nam vẫn là hôm qua, dù database và máy chủ đặt múi giờ khác. */
  @Test
  void daysFollowVietnamTime() {
    long session = sessionsOf(concert).getFirst();
    sell(session, "Sàn", 1);
    ZoneId vietnam = ZoneId.of("Asia/Ho_Chi_Minh");
    LocalDate today = LocalDate.now(vietnam);
    boughtAt(today.atStartOfDay(vietnam).minusMinutes(1).toOffsetDateTime());
    assertThat(find(concert, null).days())
        .filteredOn(day -> day.sold() > 0)
        .extracting(DaySales::date)
        .containsExactly(today.minusDays(1));

    boughtAt(today.atStartOfDay(vietnam).toOffsetDateTime());
    assertThat(find(concert, null).days().getLast().sold()).isEqualTo(1);

    // Mua lâu rồi thì không còn trong biểu đồ, nhưng vẫn là vé đã bán.
    boughtAt(today.minusDays(30).atTime(23, 59).atZone(vietnam).toOffsetDateTime());
    SalesStats sales = find(concert, null);
    assertThat(sales.days()).allMatch(day -> day.sold() == 0);
    assertThat(sales.sessions().getFirst().sold()).isEqualTo(1);
  }

  @Test
  void onlyAdminsCanSeeTheApi() {
    LoggedInUser admin = createUser("admin@example.com", "ADMIN");
    LoggedInUser guest = createUser("binh@example.com", "USER");
    String path = "/api/admin/stats";

    assertThat(mvc.get().uri(path)).hasStatus(401);
    assertThat(mvc.get().uri(path).with(user(guest))).hasStatus(403);

    var response = mvc.get().uri(path + "?eventId=" + concert + "&when=UPCOMING").with(user(admin));
    var body = assertThat(response).hasStatusOk().bodyJson();
    body.extractingPath("$.sessions[0].title").isEqualTo("Đêm Nhạc Sóng Ngầm");
    body.extractingPath("$.days[0].date").asString().matches("\\d{4}-\\d{2}-\\d{2}");

    assertThat(mvc.get().uri(path + "?eventId=0").with(user(admin))).hasStatus(404);
    assertThat(mvc.get().uri(path + "?eventId=abc").with(user(admin))).hasStatus(400);
    assertThat(mvc.get().uri(path + "?when=SOON").with(user(admin))).hasStatus(400);
  }

  @Test
  void theExcelFileHoldsTheSameNumbersAsThePage() throws Exception {
    LoggedInUser admin = createUser("admin@example.com", "ADMIN");
    long session = sessionsOf(concert).getFirst();
    long revenue = sell(session, "Sàn", 3);
    // Giờ Việt Nam là 0:30 ngày hôm sau.
    jdbc.sql("UPDATE event_sessions SET starts_at = '2030-01-01T17:30:00Z' WHERE id = :id")
        .param("id", session)
        .update();
    // Tên trông như công thức vẫn phải là chữ.
    jdbc.sql("UPDATE events SET title = '=1+1' WHERE id = :id").param("id", concert).update();
    SalesStats page = find(concert, When.UPCOMING);

    var response =
        mvc.get()
            .uri("/api/admin/stats/export?when=UPCOMING&eventId=" + concert)
            .with(user(admin))
            .exchange();

    assertThat(response).hasStatusOk();
    assertThat(response.getResponse().getHeader("Content-Disposition"))
        .matches("attachment; filename=\"seatscape-thong-ke-\\d{4}-\\d{2}-\\d{2}\\.xlsx\"");
    byte[] file = response.getResponse().getContentAsByteArray();
    // Phiên bản ZIP cần để đọc: 20 là ZIP thường, 45 là ZIP64, thứ mà LibreOffice không mở được.
    assertThat(file[4]).isEqualTo((byte) 20);
    try (var workbook = new ReadableWorkbook(new ByteArrayInputStream(file))) {
      var overview = workbook.findSheet("Tổng quan").orElseThrow().read();
      assertThat(valueOf(overview, "Sự kiện").getValue()).isEqualTo("=1+1");
      assertThat(valueOf(overview, "Sự kiện").getType()).isEqualTo(CellType.STRING);
      assertThat(valueOf(overview, "Suất diễn").getValue()).isEqualTo("Sắp diễn");
      assertThat(valueOf(overview, "Doanh thu").asNumber().longValue()).isEqualTo(revenue);

      var sessions = workbook.findSheet("Từng suất").orElseThrow().read();
      assertThat(sessions).hasSize(page.sessions().size() + 1);
      var sold = sessions.stream().filter(row -> "3".equals(row.getCell(4).getRawValue())).toList();
      assertThat(sold).hasSize(1);
      assertThat(sold.getFirst().getCellAsDate(2)).hasValue(LocalDateTime.of(2030, 1, 2, 0, 30));
      assertThat(sold.getFirst().getCellAsNumber(6).orElseThrow().longValue()).isEqualTo(revenue);

      var sections = workbook.findSheet("Từng khu").orElseThrow().read();
      assertThat(sections.stream().skip(1).map(row -> row.getCellText(1)))
          .containsExactlyElementsOf(page.sections().stream().map(SectionSales::section).toList());

      var days = workbook.findSheet("Theo ngày mua").orElseThrow().read();
      assertThat(days).hasSize(31);
      assertThat(days.getLast().getCellAsDate(0).orElseThrow().toLocalDate())
          .isEqualTo(page.days().getLast().date());
      assertThat(days.getLast().getCellAsNumber(1).orElseThrow().intValue()).isEqualTo(3);
    }
  }

  /** Ô bên phải cái tên này. */
  private static Cell valueOf(List<Row> rows, String name) {
    return rows.stream()
        .filter(row -> name.equals(row.getCellText(0)))
        .findFirst()
        .orElseThrow()
        .getCell(1);
  }

  @Test
  void onlyAdminsCanDownloadTheExcelFile() {
    String path = "/api/admin/stats/export";
    assertThat(mvc.get().uri(path)).hasStatus(401);
    for (String role : List.of("USER", "STAFF")) {
      var person = createUser(role.toLowerCase() + "@example.com", role);
      assertThat(mvc.get().uri(path).with(user(person))).hasStatus(403);
    }
    LoggedInUser admin = createUser("admin@example.com", "ADMIN");
    assertThat(mvc.get().uri(path + "?eventId=0").with(user(admin))).hasStatus(404);
    assertThat(mvc.get().uri(path + "?when=SOON").with(user(admin))).hasStatus(400);
  }

  private SalesStats find(Long event, When when) {
    return stats.find(event, when).orElseThrow();
  }

  /** Bán {@code count} ghế trong một đơn, trả về số tiền. */
  private long sell(long session, String section, int count) {
    Long[] seats = freeSeats(session, section, count);
    long total =
        jdbc.sql(
                """
                SELECT sum(price) FROM session_seat_states
                WHERE session_id = :session AND seat_id = ANY(:seats)
                """)
            .param("session", session)
            .param("seats", seats)
            .query(Long.class)
            .single();
    long order = createOrder(session, seats, "PAID", total);
    jdbc.sql(
            """
            UPDATE session_seats SET status = 'SOLD', price = list_price, order_id = :order
            WHERE session_id = :session AND seat_id = ANY(:seats)
            """)
        .param("order", order)
        .param("session", session)
        .param("seats", seats)
        .update();
    jdbc.sql(
            """
            INSERT INTO tickets (order_id, session_id, seat_id, price)
            SELECT order_id, session_id, seat_id, price FROM session_seats WHERE order_id = :order
            """)
        .param("order", order)
        .update();
    return total;
  }

  private Long[] freeSeats(long session, String section, int count) {
    return jdbc.sql(
            """
            SELECT seat_id FROM session_seats JOIN seats ON seats.id = seat_id
            WHERE session_id = :session AND section = :section AND status = 'AVAILABLE'
            ORDER BY seat_id LIMIT :count
            """)
        .param("session", session)
        .param("section", section)
        .param("count", count)
        .query(Long.class)
        .list()
        .toArray(Long[]::new);
  }

  private long createOrder(long session, Long[] seats, String status, long total) {
    return jdbc.sql(
            """
            INSERT INTO orders (user_id, session_id, seat_ids, status, total, idempotency_key)
            VALUES (:user, :session, :seats, :status, :total, gen_random_uuid()::text)
            RETURNING id
            """)
        .param("user", buyer)
        .param("session", session)
        .param("seats", seats)
        .param("status", status)
        .param("total", total)
        .query(Long.class)
        .single();
  }

  private void boughtAt(OffsetDateTime time) {
    jdbc.sql("UPDATE orders SET created_at = :time").param("time", time).update();
  }

  private long eventId(String code) {
    return jdbc.sql("SELECT id FROM events WHERE code = :code")
        .param("code", code)
        .query(Long.class)
        .single();
  }

  private List<Long> sessionsOf(long event) {
    return jdbc.sql("SELECT id FROM event_sessions WHERE event_id = :id ORDER BY starts_at, id")
        .param("id", event)
        .query(Long.class)
        .list();
  }

  private int count(String sql) {
    return jdbc.sql(sql).query(Integer.class).single();
  }

  private LoggedInUser createUser(String email, String role) {
    jdbc.sql("INSERT INTO users (email, password_hash, role) VALUES (:email, 'x', :role)")
        .param("email", email)
        .param("role", role)
        .update();
    return (LoggedInUser) accounts.loadUserByUsername(email);
  }
}
