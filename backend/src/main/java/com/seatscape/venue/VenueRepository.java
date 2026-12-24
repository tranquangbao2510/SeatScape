package com.seatscape.venue;

import com.seatscape.venue.PlanImpact.TakenSeat;
import com.seatscape.venue.VenueLayouts.EditableVenue;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

@Repository
class VenueRepository {

  private static final int BATCH_SIZE = 500;
  private static final String ROW_VERSION = "xmin::text || ctid::text";
  private static final TypeReference<Map<String, Long>> PRICES = new TypeReference<>() {};

  private final JdbcClient jdbc;
  private final JdbcTemplate jdbcTemplate;
  private final JsonMapper json;
  private final ScoringFormulas formulas;

  VenueRepository(
      JdbcClient jdbc, JdbcTemplate jdbcTemplate, JsonMapper json, ScoringFormulas formulas) {
    this.jdbc = jdbc;
    this.jdbcTemplate = jdbcTemplate;
    this.json = json;
    this.formulas = formulas;
  }

  /** Suất chưa diễn xong. Dùng với {@code event_sessions s} và {@code events e}. */
  private static final String NOT_OVER =
      """
      (s.status = 'ON_SALE'
       AND s.starts_at + e.duration_minutes * interval '1 minute' > statement_timestamp())
      """;

  /**
   * @param sectionPrices {@code null} nếu ban tổ chức không được tự chỉnh phòng này
   * @param formulaVersion bản công thức đã chấm số điểm đang lưu, có thể cũ hơn bản đang chạy
   * @param rowVersion xem {@link #findRowVersion}
   */
  record Venue(
      long id,
      String code,
      String name,
      int revision,
      LayoutConfig layout,
      Map<String, Long> sectionPrices,
      String formulaVersion,
      String rowVersion,
      List<Seat> seats) {

    Venue withLayout(LayoutConfig newLayout, List<Seat> newSeats) {
      return new Venue(
          id, code, name, revision, newLayout, sectionPrices, formulaVersion, rowVersion, newSeats);
    }
  }

  /**
   * Một phòng sắp được lưu.
   *
   * @param sectionPrices có giá theo khu nghĩa là ban tổ chức được tự chỉnh phòng này
   */
  record NamedVenue(
      String code, String name, LayoutConfig layout, Map<String, Long> sectionPrices) {}

  record Seat(
      long id,
      String section,
      String row,
      int number,
      double x,
      double y,
      double z,
      double yaw,
      int segment,
      SeatView view) {

    Seat(long id, SeatPosition at, SeatView view) {
      this(
          id,
          at.section(),
          at.row(),
          at.number(),
          at.x(),
          at.y(),
          at.z(),
          at.yaw(),
          at.segment(),
          view);
    }
  }

  /** Tên ghế. Đổi sơ đồ mà tên còn nguyên thì vẫn là ghế đó. */
  record SeatKey(String section, String row, int number) {
    static SeatKey of(Seat seat) {
      return new SeatKey(seat.section(), seat.row(), seat.number());
    }

    static SeatKey of(SeatPosition seat) {
      return new SeatKey(seat.section(), seat.row(), seat.number());
    }
  }

  private record Place(double x, double y, double z, double yaw) {}

  /** Ghế đang có người giữ hoặc đã bán ở ít nhất một suất chưa diễn xong. */
  record Taken(long id, SeatKey key, Place place, boolean isSold) {}

  /**
   * Cấu hình và ghế phải cùng một thời điểm, nên hai câu truy vấn dùng chung một ảnh chụp dữ liệu.
   */
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  Optional<Venue> findByCode(String code) {
    return findVenue("code = :code", code);
  }

  /**
   * Lọc ngay trong câu truy vấn: phòng không cho tự chỉnh thì cấu hình đang lưu có thể là bản cũ,
   * nay không còn hợp lệ nên đọc lên là lỗi.
   */
  Optional<Venue> findEditable(String code) {
    return findVenue("code = :code AND section_prices IS NOT NULL", code);
  }

  private Optional<Venue> findVenue(String condition, String code) {
    return jdbc.sql(
            "SELECT *, %s AS row_version FROM venues WHERE %s".formatted(ROW_VERSION, condition))
        .param("code", code)
        .query((rs, rowNum) -> {
          long id = rs.getLong("id");
          String prices = rs.getString("section_prices");
          return new Venue(
              id,
              rs.getString("code"),
              rs.getString("name"),
              rs.getInt("layout_revision"),
              json.readValue(rs.getString("layout_config"), LayoutConfig.class),
              prices == null ? null : json.readValue(prices, PRICES),
              findFormulaVersion(id),
              rs.getString("row_version"),
              findSeats(id));
        })
        .optional();
  }

  /**
   * Dấu của lần lưu gần nhất: giao dịch nào ghi dòng này và ghi ở đâu, PostgreSQL tự giữ. {@link
   * #save} lần nào cũng ghi lại dòng của phòng, nên dấu còn nguyên là phòng, ghế và điểm còn
   * nguyên. {@code layout_revision} thì không đủ, vì chấm lại điểm hay đổi tên phòng không làm nó
   * tăng.
   */
  Optional<String> findRowVersion(String code) {
    return jdbc.sql("SELECT %s FROM venues WHERE code = :code".formatted(ROW_VERSION))
        .param("code", code)
        .query(String.class)
        .optional();
  }

  List<EditableVenue> findEditable() {
    return jdbc.sql(
            """
            SELECT code, name,
                   (SELECT count(*) FROM seats WHERE venue_id = venues.id AND is_active) AS seat_count
            FROM venues
            WHERE section_prices IS NOT NULL
            ORDER BY name
            """)
        .query((rs, rowNum) ->
            new EditableVenue(rs.getString("code"), rs.getString("name"), rs.getInt("seat_count")))
        .list();
  }

  List<Taken> findTaken(long venueId) {
    return jdbc.sql(
            """
            SELECT seats.id, section, row_label, seat_number, x, y, z, yaw,
                   bool_or(state.status = 'SOLD') AS is_sold
            FROM seats
            JOIN session_seat_states state ON state.seat_id = seats.id
            JOIN event_sessions s ON s.id = state.session_id
            JOIN events e ON e.id = s.event_id
            WHERE seats.venue_id = :venueId AND state.status <> 'AVAILABLE' AND %s
            GROUP BY seats.id
            ORDER BY section, length(row_label), row_label, seat_number
            """
                .formatted(NOT_OVER))
        .param("venueId", venueId)
        .query((rs, rowNum) ->
            new Taken(
                rs.getLong("id"),
                new SeatKey(
                    rs.getString("section"), rs.getString("row_label"), rs.getInt("seat_number")),
                new Place(
                    rs.getDouble("x"), rs.getDouble("y"), rs.getDouble("z"), rs.getDouble("yaw")),
                rs.getBoolean("is_sold")))
        .list();
  }

  static PlanImpact impactOf(List<SeatPosition> seats, List<Taken> taken) {
    Map<SeatKey, Place> places = new HashMap<>();
    for (SeatPosition seat : seats) {
      places.put(SeatKey.of(seat), new Place(seat.x(), seat.y(), seat.z(), seat.yaw()));
    }
    List<TakenSeat> lost = new ArrayList<>();
    List<TakenSeat> moved = new ArrayList<>();
    for (Taken seat : taken) {
      SeatKey key = seat.key();
      Place place = places.get(key);
      if (seat.place().equals(place)) continue;
      (place == null ? lost : moved)
          .add(new TakenSeat(key.section(), key.row(), key.number(), seat.isSold()));
    }
    return new PlanImpact(lost, moved);
  }

  List<SeatView> score(LayoutConfig layout) {
    return SeatScorer.score(layout, formulas.forType(layout.type()));
  }

  /** Mọi ghế của một phòng luôn được chấm cùng lúc, nên xem một ghế là đủ. */
  private String findFormulaVersion(long venueId) {
    return jdbc.sql(
            """
            SELECT formula_version
            FROM seat_views JOIN seats ON seats.id = seat_views.seat_id
            WHERE venue_id = :venueId
            LIMIT 1
            """)
        .param("venueId", venueId)
        .query(String.class)
        .single();
  }

  private List<Seat> findSeats(long venueId) {
    return jdbc.sql(
            """
            SELECT *
            FROM seats JOIN seat_views ON seat_views.seat_id = seats.id
            WHERE venue_id = :venueId AND is_active
            ORDER BY section, length(row_label), row_label, seat_number
            """)
        .param("venueId", venueId)
        .query((rs, rowNum) ->
            new Seat(
                rs.getLong("id"),
                rs.getString("section"),
                rs.getString("row_label"),
                rs.getInt("seat_number"),
                rs.getDouble("x"),
                rs.getDouble("y"),
                rs.getDouble("z"),
                rs.getDouble("yaw"),
                rs.getInt("segment_no"),
                readView(rs)))
        .list();
  }

  private static SeatView readView(ResultSet rs) throws SQLException {
    return new SeatView(
        rs.getDouble("distance"),
        rs.getDouble("horizontal_angle"),
        rs.getDouble("off_axis_angle"),
        rs.getDouble("elevation_angle"),
        rs.getObject("c_value_mm", Integer.class),
        new SeatView.Scores(
            rs.getObject("distance_score", Integer.class),
            rs.getObject("horizontal_angle_score", Integer.class),
            rs.getInt("off_axis_score"),
            rs.getInt("elevation_score"),
            rs.getInt("c_value_score")),
        rs.getInt("score"));
  }

  /**
   * Từ đây tới hết giao dịch, ai muốn giữ hay mua ghế thì phải chờ. Khoá cả bảng để không khoá từng
   * ghế chéo thứ tự với họ.
   */
  @Transactional(propagation = Propagation.MANDATORY)
  void lockSeats() {
    jdbc.sql("LOCK TABLE session_seats IN EXCLUSIVE MODE").update();
  }

  /**
   * Lưu được hết các phòng đọc từ file, hoặc không phòng nào. Phòng mà ban tổ chức tự chỉnh thì giữ
   * sơ đồ và giá đang có trong database, file chỉ dùng cho lần đầu.
   */
  @Transactional
  void saveAll(List<NamedVenue> loaded) {
    lockSeats();
    for (NamedVenue venue : loaded) {
      Optional<Venue> edited =
          venue.sectionPrices() == null ? Optional.empty() : findEditable(venue.code());
      save(
          edited
              .map(
                  it -> new NamedVenue(venue.code(), venue.name(), it.layout(), it.sectionPrices()))
              .orElse(venue));
    }
  }

  /**
   * Lưu khán phòng và làm cho bảng ghế khớp với cấu hình. Ghế còn trong cấu hình thì giữ nguyên id,
   * ghế không còn thì bị bỏ. Điểm nhìn được chấm lại từ đầu. Phải gọi {@link #lockSeats} trước.
   */
  @Transactional(propagation = Propagation.MANDATORY)
  void save(NamedVenue venue) {
    LayoutConfig layout = venue.layout();
    long venueId =
        jdbc.sql(
                """
                INSERT INTO venues (code, name, type, layout_config, section_prices)
                VALUES (:code, :name, :type, :layout::jsonb, :prices::jsonb)
                ON CONFLICT (code) DO UPDATE
                SET name = excluded.name,
                    type = excluded.type,
                    layout_config = excluded.layout_config,
                    section_prices = excluded.section_prices,
                    layout_revision = venues.layout_revision + CASE
                      WHEN (venues.layout_config, venues.section_prices)
                           IS DISTINCT FROM (excluded.layout_config, excluded.section_prices)
                      THEN 1 ELSE 0 END
                RETURNING id
                """)
            .param("code", venue.code())
            .param("name", venue.name())
            .param("type", layout.type().name())
            .param("layout", json.writeValueAsString(layout))
            .param(
                "prices",
                venue.sectionPrices() == null
                    ? null
                    : json.writeValueAsString(venue.sectionPrices()),
                Types.VARCHAR)
            .query(Long.class)
            .single();

    List<SeatPosition> seats = LayoutGenerator.seats(layout);
    if (!impactOf(seats, findTaken(venueId)).lost().isEmpty()) {
      throw new IllegalStateException(
          venue.code() + ".json: không bỏ bớt ghế được, vì có ghế đã bán hoặc đang có người giữ");
    }
    removeSeatsNotIn(venueId, seats);
    upsertSeats(venueId, seats);
    replaceViews(venueId, layout, seats);
  }

  /**
   * Rút ghế khỏi các suất chưa diễn xong. Suất đã diễn thì để nguyên, nên ghế nào từng nằm trong
   * suất đã diễn hay từng có vé thì chỉ ẩn đi chứ không xoá.
   */
  private void removeSeatsNotIn(long venueId, List<SeatPosition> seats) {
    List<Long> removed =
        jdbc.sql(
                """
                SELECT id FROM seats
                WHERE venue_id = :venueId AND is_active
                  AND (section, row_label, seat_number) NOT IN (
                    SELECT * FROM unnest(:sections::text[], :rows::text[], :numbers::integer[]))
                """)
            .param("venueId", venueId)
            .param("sections", seats.stream().map(SeatPosition::section).toArray(String[]::new))
            .param("rows", seats.stream().map(SeatPosition::row).toArray(String[]::new))
            .param("numbers", seats.stream().map(SeatPosition::number).toArray(Integer[]::new))
            .query(Long.class)
            .list();
    if (removed.isEmpty()) return;

    Long[] ids = removed.toArray(Long[]::new);
    jdbc.sql(
            """
            DELETE FROM session_seats
            USING event_sessions s JOIN events e ON e.id = s.event_id
            WHERE s.id = session_seats.session_id AND seat_id = ANY(:ids) AND %s
              AND (session_seats.status = 'AVAILABLE'
                   OR (session_seats.status = 'HELD' AND hold_expires_at <= statement_timestamp()))
            """
                .formatted(NOT_OVER))
        .param("ids", ids)
        .update();
    jdbc.sql("UPDATE seats SET is_active = false WHERE id = ANY(:ids)").param("ids", ids).update();
    jdbc.sql(
            """
            DELETE FROM seats
            WHERE id = ANY(:ids)
              AND NOT EXISTS (SELECT FROM session_seats WHERE seat_id = seats.id)
              -- Vé đã huỷ vẫn phải nói được là từng của ghế nào.
              AND NOT EXISTS (SELECT FROM tickets WHERE seat_id = seats.id)
            """)
        .param("ids", ids)
        .update();
  }

  private void upsertSeats(long venueId, List<SeatPosition> seats) {
    jdbcTemplate.batchUpdate(
        """
        INSERT INTO seats (venue_id, section, row_label, seat_number, x, y, z, yaw, segment_no)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (venue_id, section, row_label, seat_number) DO UPDATE
        SET x = excluded.x, y = excluded.y, z = excluded.z, yaw = excluded.yaw,
            segment_no = excluded.segment_no, is_active = true
        WHERE (seats.x, seats.y, seats.z, seats.yaw, seats.segment_no, seats.is_active)
              IS DISTINCT FROM
              (excluded.x, excluded.y, excluded.z, excluded.yaw, excluded.segment_no, true)
        """,
        seats,
        BATCH_SIZE,
        (ps, seat) -> {
          ps.setLong(1, venueId);
          ps.setString(2, seat.section());
          ps.setString(3, seat.row());
          ps.setInt(4, seat.number());
          ps.setDouble(5, seat.x());
          ps.setDouble(6, seat.y());
          ps.setDouble(7, seat.z());
          ps.setDouble(8, seat.yaw());
          ps.setInt(9, seat.segment());
        });
  }

  private void replaceViews(long venueId, LayoutConfig layout, List<SeatPosition> seats) {
    jdbc.sql(
            """
            DELETE FROM seat_views USING seats
            WHERE seats.id = seat_views.seat_id AND seats.venue_id = :venueId
            """)
        .param("venueId", venueId)
        .update();

    String formulaVersion = formulas.forType(layout.type()).version();
    List<SeatView> views = score(layout);
    List<Object[]> rows = new ArrayList<>(seats.size());
    for (int i = 0; i < seats.size(); i++) {
      SeatPosition seat = seats.get(i);
      SeatView view = views.get(i);
      rows.add(
          new Object[] {
            view.distance(),
            view.horizontalAngle(),
            view.offAxisAngle(),
            view.elevationAngle(),
            view.cValueMm(),
            view.scores().distance(),
            view.scores().horizontalAngle(),
            view.scores().offAxisAngle(),
            view.scores().elevationAngle(),
            view.scores().cValueMm(),
            view.score(),
            formulaVersion,
            venueId,
            seat.section(),
            seat.row(),
            seat.number()
          });
    }
    jdbcTemplate.batchUpdate(
        """
        INSERT INTO seat_views (
          seat_id, distance, horizontal_angle, off_axis_angle, elevation_angle, c_value_mm,
          distance_score, horizontal_angle_score, off_axis_score, elevation_score, c_value_score,
          score, formula_version)
        SELECT id, ?, ?, ?, ?, ?::integer, ?::integer, ?::integer, ?, ?, ?, ?, ?
        FROM seats
        WHERE venue_id = ? AND section = ? AND row_label = ? AND seat_number = ?
        """,
        rows);
  }
}
