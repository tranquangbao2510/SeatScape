package com.seatscape.limit;

import static org.assertj.core.api.Assertions.assertThat;

import com.seatscape.TestDatabase;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpClient.Version;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublisher;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

/** Chạy qua máy chủ thật, vì MockMvc không có cách gửi từng khúc. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestDatabase.class)
class BodySizeTest {

  private static final int LIMIT = 64 * 1024;

  @LocalServerPort int port;

  @Test
  void refusesBodiesOverTheLimit() throws Exception {
    assertThat(send(BodyPublishers.ofString("a".repeat(LIMIT + 1)))).isEqualTo(413);
  }

  @Test
  void refusesBodiesOfUnknownLength() throws Exception {
    byte[] small = "{}".getBytes();
    assertThat(send(BodyPublishers.fromPublisher(BodyPublishers.ofByteArray(small))))
        .isEqualTo(411);
  }

  /** 403 là đã qua được lớp này, tới lớp kiểm tra CSRF. */
  @Test
  void letsOrdinaryBodiesThrough() throws Exception {
    assertThat(send(BodyPublishers.ofString("a".repeat(LIMIT)))).isEqualTo(403);
  }

  private int send(BodyPublisher body) throws IOException, InterruptedException {
    try (var client = HttpClient.newBuilder().version(Version.HTTP_1_1).build()) {
      var request =
          HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/advisor/parse"))
              .header("Content-Type", "application/json")
              .POST(body)
              .build();
      return client.send(request, BodyHandlers.discarding()).statusCode();
    }
  }
}
