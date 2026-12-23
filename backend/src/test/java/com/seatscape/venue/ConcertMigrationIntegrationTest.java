package com.seatscape.venue;

import static org.assertj.core.api.Assertions.assertThat;

import com.seatscape.venue.LayoutConfig.StraightSection;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.io.IOException;
import java.time.Duration;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import tools.jackson.databind.json.JsonMapper;

/** Nâng cấp một database đã có phòng từ trước khi có phòng concert. */
class ConcertMigrationIntegrationTest {

  private static final String OLD_CINEMA =
      """
      {"version": 1, "type": "CINEMA", "eyeHeight": 1.2,
       "focus": {"x": 0, "y": 3.2, "z": 0, "width": 12, "height": 5},
       "sections": [
         {"code": "Trước", "shape": "STRAIGHT", "rows": 2, "seatsPerRow": 4, "firstRowZ": 6,
          "rowDepth": 1.1, "riserHeight": 0.5, "seatSpacing": 0.6, "aislesAfterSeat": [],
          "aisleWidth": 1.2},
         {"code": "Sau", "shape": "STRAIGHT", "rows": 1, "seatsPerRow": 4, "firstRowZ": 9,
          "rowDepth": 1.1, "riserHeight": 0.5, "seatSpacing": 0.6, "aislesAfterSeat": [],
          "aisleWidth": 1.2}]}
      """;

  @Test
  void oldVenuesStayReadable() throws IOException {
    try (var postgres =
        EmbeddedPostgres.builder().setPGStartupWait(Duration.ofSeconds(60)).start()) {
      var database = postgres.getPostgresDatabase();
      Flyway.configure().dataSource(database).target("3").load().migrate();
      var jdbc = JdbcClient.create(database);
      jdbc.sql(
              """
              INSERT INTO venues (code, name, type, layout_config)
              VALUES ('old', 'Phòng cũ', 'CINEMA', :layout::jsonb)
              """)
          .param("layout", OLD_CINEMA)
          .update();

      Flyway.configure().dataSource(database).load().migrate();

      String stored = jdbc.sql("SELECT layout_config FROM venues").query(String.class).single();
      LayoutConfig layout = JsonMapper.shared().readValue(stored, LayoutConfig.class);
      assertThat(layout.sections())
          .extracting(section -> section.code())
          .containsExactly("Trước", "Sau");
      assertThat(layout.sections()).allMatch(section -> section.seatType() == SeatType.ROCKER);
      assertThat(layout.sections())
          .allMatch(section -> section instanceof StraightSection && section.firstRowY() == 0);
      assertThat(layout.outdoor()).isFalse();
    }
  }
}
