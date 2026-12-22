package com.seatscape.health;

import java.time.OffsetDateTime;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {

  private static final Logger log = LoggerFactory.getLogger(HealthController.class);

  private final JdbcClient jdbc;

  public HealthController(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  /** Hỏi thật database, nên trả về UP nghĩa là cả backend lẫn database đều dùng được. */
  @GetMapping("/api/health")
  public ResponseEntity<HealthResponse> health() {
    try {
      HealthResponse body =
          jdbc.sql(
                  """
                  SELECT version, now() AS database_time
                  FROM flyway_schema_history
                  WHERE success AND version IS NOT NULL
                  ORDER BY installed_rank DESC
                  LIMIT 1
                  """)
              .query((rs, rowNum) ->
                  HealthResponse.up(
                      rs.getString("version"),
                      rs.getObject("database_time", OffsetDateTime.class).toInstant()))
              .single();
      return ResponseEntity.ok(body);
    } catch (DataAccessException e) {
      log.error("Health check could not query the database", e);
      return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
          .body(HealthResponse.databaseDown());
    }
  }
}
