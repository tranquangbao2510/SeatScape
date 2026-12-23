package com.seatscape;

import com.zaxxer.hikari.HikariDataSource;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import javax.sql.DataSource;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

/** Cho các test có nhiều người bấm cùng một lúc. */
@TestConfiguration(proxyBeanMethods = false)
public class Crowd {

  /**
   * Dùng chung một số kết nối như app thật. Mở 200 kết nối mới một lúc thì rất chậm trên Windows.
   */
  @Bean
  @Primary
  DataSource pool(EmbeddedPostgres postgres) {
    var pool = new HikariDataSource();
    pool.setJdbcUrl(postgres.getJdbcUrl("postgres", "postgres"));
    pool.setMaximumPoolSize(40);
    return pool;
  }

  /** Cho mọi yêu cầu xuất phát cùng một lúc rồi chờ hết. Yêu cầu nào lỗi thì test lỗi theo. */
  public static <T> List<T> race(List<Callable<T>> requests) throws Exception {
    var start = new CountDownLatch(1);
    try (var threads = Executors.newFixedThreadPool(requests.size())) {
      List<Future<T>> answers = new ArrayList<>();
      for (Callable<T> request : requests) {
        answers.add(
            threads.submit(() -> {
              start.await();
              return request.call();
            }));
      }
      start.countDown();
      List<T> results = new ArrayList<>();
      for (Future<T> answer : answers) results.add(answer.get());
      return results;
    }
  }
}
