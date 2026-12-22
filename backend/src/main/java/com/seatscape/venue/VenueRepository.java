package com.seatscape.venue;

import java.util.List;
import java.util.Optional;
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

  VenueRepository(JdbcClient jdbc, JdbcTemplate jdbcTemplate, JsonMapper json) {
    this.jdbc = jdbc;
    this.jdbcTemplate = jdbcTemplate;
    this.json = json;
  }

  record Venue(String code, String name, LayoutConfig layout, List<Seat> seats) {}

  private record VenueRow(long id, String code, String name, LayoutConfig layout) {}

  record Seat(
      long id, String section, String row, int number, double x, double y, double z, int segment) {}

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
        .map(row -> new Venue(row.code(), row.name(), row.layout(), findSeats(row.id())));
  }

  private List<Seat> findSeats(long venueId) {
    return jdbc.sql(
            """
            SELECT id, section, row_label, seat_number, x, y, z, segment_no
            FROM seats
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
                rs.getInt("segment_no")))
        .list();
  }

  /**
   * Lưu khán phòng và làm cho bảng ghế khớp với cấu hình. Ghế còn trong cấu hình thì giữ nguyên id,
   * ghế không còn thì bị xoá.
   */
  @Transactional
  void save(String code, String name, LayoutConfig layout) {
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
            .param("code", code)
            .param("name", name)
            .param("type", layout.type().name())
            .param("layout", json.writeValueAsString(layout))
            .query(Long.class)
            .single();

    List<SeatPosition> seats = LayoutGenerator.seats(layout);
    deleteSeatsNotIn(venueId, seats);
    upsertSeats(venueId, seats);
  }

  private void deleteSeatsNotIn(long venueId, List<SeatPosition> seats) {
    jdbc.sql(
            """
            DELETE FROM seats
            WHERE venue_id = :venueId
              AND (section, row_label, seat_number) NOT IN (
                SELECT * FROM unnest(:sections::text[], :rows::text[], :numbers::integer[]))
            """)
        .param("venueId", venueId)
        .param("sections", seats.stream().map(SeatPosition::section).toArray(String[]::new))
        .param("rows", seats.stream().map(SeatPosition::row).toArray(String[]::new))
        .param("numbers", seats.stream().map(SeatPosition::number).toArray(Integer[]::new))
        .update();
  }

  private void upsertSeats(long venueId, List<SeatPosition> seats) {
    jdbcTemplate.batchUpdate(
        """
        INSERT INTO seats (venue_id, section, row_label, seat_number, x, y, z, segment_no)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (venue_id, section, row_label, seat_number) DO UPDATE
        SET x = excluded.x, y = excluded.y, z = excluded.z, segment_no = excluded.segment_no
        WHERE (seats.x, seats.y, seats.z, seats.segment_no)
          IS DISTINCT FROM (excluded.x, excluded.y, excluded.z, excluded.segment_no)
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
          ps.setInt(8, seat.segment());
        });
  }
}
