package com.seatscape.account;

import jakarta.servlet.http.Cookie;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.HashMap;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MockMvcTester.MockMvcRequestBuilder;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** Giữ cookie giữa các lần gọi, và chép mã CSRF từ cookie sang header như frontend. */
class Browser {

  final Map<String, Cookie> cookies = new HashMap<>();

  private final MockMvcTester mvc;
  private final String address;

  Browser(MockMvcTester mvc) {
    this(mvc, "127.0.0.1");
  }

  /**
   * @param address địa chỉ mạng của máy này
   */
  Browser(MockMvcTester mvc, String address) {
    this.mvc = mvc;
    this.address = address;
    me();
  }

  /** Cookie là mã phiên viết dạng Base64. */
  String sessionId() {
    byte[] decoded = Base64.getDecoder().decode(cookies.get("SESSION").getValue());
    return new String(decoded, StandardCharsets.UTF_8);
  }

  MvcTestResult me() {
    return send(mvc.get().uri("/api/auth/me"));
  }

  MvcTestResult register(String email, String password) {
    return send(
        mvc.post()
            .uri("/api/auth/register")
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"email\": \"%s\", \"password\": \"%s\"}".formatted(email, password)));
  }

  MvcTestResult login(String email, String password) {
    return send(
        mvc.post().uri("/api/auth/login").param("email", email).param("password", password));
  }

  MvcTestResult logout() {
    return send(mvc.post().uri("/api/auth/logout"));
  }

  MvcTestResult send(MockMvcRequestBuilder request) {
    if (!cookies.isEmpty()) request.cookie(cookies.values().toArray(Cookie[]::new));
    Cookie csrf = cookies.get("XSRF-TOKEN");
    if (csrf != null) request.header("X-XSRF-TOKEN", csrf.getValue());
    request.with(sent -> {
      sent.setRemoteAddr(address);
      return sent;
    });
    MvcTestResult result = request.exchange();
    for (Cookie cookie : result.getResponse().getCookies()) {
      if (cookie.getMaxAge() == 0) cookies.remove(cookie.getName());
      else cookies.put(cookie.getName(), cookie);
    }
    return result;
  }
}
