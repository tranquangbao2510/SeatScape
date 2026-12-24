package com.seatscape.health;

import static org.assertj.core.api.Assertions.assertThat;

import com.seatscape.TestDatabase;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
class HealthApiIntegrationTest {

  @Autowired MockMvcTester mvc;

  @Test
  void reportsUpAndTheMigratedSchemaVersion() {
    var response = mvc.get().uri("/api/health").exchange();

    assertThat(response).hasStatusOk();
    assertThat(response).bodyJson().extractingPath("$.status").isEqualTo("UP");
    assertThat(response).bodyJson().extractingPath("$.database").isEqualTo("UP");
    assertThat(response).bodyJson().extractingPath("$.schemaVersion").isEqualTo("12");
    assertThat(response).bodyJson().extractingPath("$.databaseTime").asString().endsWith("Z");
  }
}
