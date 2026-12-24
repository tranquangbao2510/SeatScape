package com.seatscape.event;

import static org.assertj.core.api.Assertions.assertThat;

import com.seatscape.TestDatabase;
import com.zaxxer.hikari.HikariDataSource;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

/** Chỉ có một kết nối: API nào cần hai kết nối cùng lúc thì sẽ kẹt, ở đây thấy ngay. */
@SpringBootTest
@AutoConfigureMockMvc
@Import({TestDatabase.class, SmallPoolTest.SmallPool.class})
class SmallPoolTest {

  @TestConfiguration(proxyBeanMethods = false)
  static class SmallPool {

    @Bean
    @Primary
    DataSource smallPool(EmbeddedPostgres postgres) {
      var pool = new HikariDataSource();
      pool.setJdbcUrl(postgres.getJdbcUrl("postgres", "postgres"));
      // Flyway cần hai kết nối lúc khởi động. Test giữ riêng một cái, còn lại đúng một.
      pool.setMaximumPoolSize(2);
      pool.setConnectionTimeout(2000);
      return pool;
    }
  }

  @Autowired MockMvcTester mvc;
  @Autowired EventRepository events;
  @Autowired DataSource pool;

  @Test
  void everyPublicPageNeedsOnlyOneConnection() throws Exception {
    long event = events.findUpcoming().getFirst().id();
    long session = events.findById(event).orElseThrow().sessions().getFirst().id();
    try (var occupied = pool.getConnection()) {
      for (String path :
          new String[] {
            "/api/events",
            "/api/events/" + event,
            "/api/sessions/" + session,
            "/api/sessions/" + session + "/layout",
            "/api/sessions/" + session + "/prices",
            "/api/sessions/" + session + "/availability"
          }) {
        assertThat(mvc.get().uri(path)).hasStatusOk();
      }
    }
  }
}
