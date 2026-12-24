package com.seatscape.advisor;

import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class AdvisorRepository {

  private final JdbcClient jdbc;

  AdvisorRepository(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  /** Mọi ghế của suất, kể cả ghế không còn trống. Từng hàng một, trong hàng thì theo số ghế. */
  List<OfferedSeat> findSeats(long sessionId) {
    return jdbc.sql(
            """
            SELECT seats.*, session_seats.price, seat_views.*
            FROM session_seats
            JOIN seats ON seats.id = session_seats.seat_id
            JOIN seat_views ON seat_views.seat_id = seats.id
            WHERE session_seats.session_id = :sessionId
            ORDER BY section, length(row_label), row_label, seat_number
            """)
        .param("sessionId", sessionId)
        .query((rs, rowNum) ->
            new OfferedSeat(
                rs.getLong("id"),
                rs.getString("section"),
                rs.getString("row_label"),
                rs.getInt("seat_number"),
                rs.getInt("segment_no"),
                rs.getDouble("x"),
                rs.getDouble("y"),
                rs.getDouble("z"),
                rs.getLong("price"),
                rs.getDouble("distance"),
                rs.getDouble("elevation_angle"),
                rs.getInt("score"),
                rs.getInt("off_axis_score"),
                rs.getInt("elevation_score"),
                rs.getInt("c_value_score")))
        .list();
  }
}
