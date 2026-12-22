package com.seatscape.health;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.seatscape.health.HealthResponse.Status;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;

class HealthControllerTest {

  @Test
  void returns503WhenTheDatabaseIsUnreachable() {
    JdbcClient jdbc = mock();
    when(jdbc.sql(anyString())).thenThrow(new DataAccessResourceFailureException("down"));

    var response = new HealthController(jdbc).health();

    assertThat(response.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
    assertThat(response.getBody()).isNotNull();
    assertThat(response.getBody().status()).isEqualTo(Status.DOWN);
    assertThat(response.getBody().database()).isEqualTo(Status.DOWN);
  }
}
