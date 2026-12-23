package com.seatscape.venue;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@Repository
class VenueRepository {

  private static final int BATCH_SIZE = 500;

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

  /**
   * @param formulaVersion bản công thức đã chấm số điểm đang lưu, có thể cũ hơn bản đang chạy
   */
  record Venue(
      String code, String name, LayoutConfig layout, String formulaVersion, List<Seat> seats) {}

  /** Một phòng vừa đọc từ file. */
  record NamedVenue(String code, String name, LayoutConfig layout) {}

  private record VenueRow(long id, String code, String name, LayoutConfig layout) {}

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
      SeatView view) {}

  /**
   * Cấu hình và ghế phải cùng một thời điểm, nên hai câu truy vấn dùng chung một ảnh chụp dữ liệu.
   */
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  Optional<Venue> findByCode(String code) {
    return jdbc.sql("SELECT id, code, name, layout_config FROM venues WHERE code = :code")
        .param("code", code)
        .query((rs, rowNum) ->
            new VenueRow(
                rs.getLong("id"),
                rs.getString("code"),
                rs.getString("name"),
                json.readValue(rs.getString("layout_config"), LayoutConfig.class)))
        .optional()
        .map(row ->
            new Venue(
                row.code(),
                row.name(),
                row.layout(),
                findFormulaVersion(row.id()),
                findSeats(row.id())));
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
            WHERE venue_id = :venueId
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

  /** Lưu được hết các phòng, hoặc không phòng nào. */
  @Transactional
  void saveAll(List<NamedVenue> loaded) {
    // Có thể đã có người đang giữ ghế. Cho họ chờ, để không khoá ghế chéo thứ tự với họ.
    jdbc.sql("LOCK TABLE session_seats IN EXCLUSIVE MODE").update();
    loaded.forEach(this::save);
  }

  /**
   * Lưu khán phòng và làm cho bảng ghế khớp với cấu hình. Ghế còn trong cấu hình thì giữ nguyên id,
   * ghế không còn thì bị xoá. Điểm nhìn được chấm lại từ đầu.
   */
  private void save(NamedVenue venue) {
    LayoutConfig layout = venue.layout();
    long venueId =
        jdbc.sql(
                """
                INSERT INTO venues (code, name, type, layout_config)
                VALUES (:code, :name, :type, :layout::jsonb)
                ON CONFLICT (code) DO UPDATE
                SET name = excluded.name,
                    type = excluded.type,
                    layout_config = excluded.layout_config
                RETURNING id
                """)
            .param("code", venue.code())
            .param("name", venue.name())
            .param("type", layout.type().name())
            .param("layout", json.writeValueAsString(layout))
            .query(Long.class)
            .single();

    List<SeatPosition> seats = LayoutGenerator.seats(layout);
    deleteSeatsNotIn(venue.code(), venueId, seats);
    upsertSeats(venueId, seats);
    replaceViews(venueId, layout, seats);
  }

  private void deleteSeatsNotIn(String code, long venueId, List<SeatPosition> seats) {
    List<Long> removed =
        jdbc.sql(
                """
                SELECT id FROM seats
                WHERE venue_id = :venueId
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
    // Chưa ai mua hay giữ thì ghế rút khỏi các suất được. Đã có người mua thì phải giữ lại ghế.
    jdbc.sql(
            """
            DELETE FROM session_seats
            WHERE seat_id = ANY(:ids)
              AND (status = 'AVAILABLE' OR (status = 'HELD' AND hold_expires_at <= statement_timestamp()))
            """)
        .param("ids", ids)
        .update();
    try {
      jdbc.sql("DELETE FROM seats WHERE id = ANY(:ids)").param("ids", ids).update();
    } catch (DataIntegrityViolationException e) {
      throw new IllegalStateException(
          code + ".json: không bỏ bớt ghế được, vì có ghế đã bán hoặc đang có người giữ", e);
    }
  }

  private void upsertSeats(long venueId, List<SeatPosition> seats) {
    jdbcTemplate.batchUpdate(
        """
        INSERT INTO seats (venue_id, section, row_label, seat_number, x, y, z, yaw, segment_no)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (venue_id, section, row_label, seat_number) DO UPDATE
        SET x = excluded.x, y = excluded.y, z = excluded.z, yaw = excluded.yaw,
            segment_no = excluded.segment_no
        WHERE (seats.x, seats.y, seats.z, seats.yaw, seats.segment_no) IS DISTINCT FROM
              (excluded.x, excluded.y, excluded.z, excluded.yaw, excluded.segment_no)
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

    ScoringFormula formula = formulas.forType(layout.type());
    List<SeatView> views = SeatScorer.score(layout, formula);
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
            formula.version(),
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
