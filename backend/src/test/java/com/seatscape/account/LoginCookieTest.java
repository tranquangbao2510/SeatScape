package com.seatscape.account;

import static org.assertj.core.api.Assertions.assertThat;

import com.seatscape.TestDatabase;
import java.io.IOException;
import java.net.CookieManager;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

/** Cấu hình cookie chỉ có tác dụng trên máy chủ thật, MockMvc không thấy được. */
@SpringBootTest(
    webEnvironment = WebEnvironment.RANDOM_PORT,
    properties = {
      "seatscape.admin.email=admin@example.com",
      "seatscape.admin.password=mat-khau-thu"
    })
@Import(TestDatabase.class)
class LoginCookieTest {

  @LocalServerPort int port;

  @Test
  void theLoginCookieIsHiddenFromScriptsAndOtherSites() throws Exception {
    var cookies = new CookieManager();
    try (var browser = HttpClient.newBuilder().cookieHandler(cookies).build()) {
      browser.send(request("/api/auth/me").build(), BodyHandlers.discarding());
      String csrf =
          cookies.getCookieStore().getCookies().stream()
              .filter(cookie -> cookie.getName().equals("XSRF-TOKEN"))
              .findFirst()
              .orElseThrow()
              .getValue();

      HttpResponse<String> login = login(browser, csrf);

      assertThat(login.statusCode()).isEqualTo(200);
      assertThat(login.body()).contains("\"role\":\"ADMIN\"");
      assertThat(login.headers().allValues("Set-Cookie"))
          .filteredOn(cookie -> cookie.startsWith("SESSION="))
          .singleElement()
          .asString()
          .contains("HttpOnly", "SameSite=Lax", "Max-Age=604800");
    }
  }

  private HttpResponse<String> login(HttpClient browser, String csrf)
      throws IOException, InterruptedException {
    return browser.send(
        request("/api/auth/login")
            .header("X-XSRF-TOKEN", csrf)
            .header("Content-Type", "application/x-www-form-urlencoded")
            .POST(BodyPublishers.ofString("email=admin@example.com&password=mat-khau-thu"))
            .build(),
        BodyHandlers.ofString());
  }

  private HttpRequest.Builder request(String path) {
    return HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path));
  }
}
