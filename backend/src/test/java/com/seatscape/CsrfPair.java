package com.seatscape;

import jakarta.servlet.http.Cookie;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/**
 * Gửi mã CSRF y như trình duyệt: một bản trong cookie, một bản trong header. Hàm {@code csrf()} có
 * sẵn của Spring Security thì thay luôn bộ kiểm tra CSRF của app, làm sai các test chạy sau nó.
 */
public final class CsrfPair {

  private static final String TOKEN = "ma-csrf";

  private CsrfPair() {}

  public static RequestPostProcessor csrf() {
    return request -> {
      request.setCookies(new Cookie("XSRF-TOKEN", TOKEN));
      request.addHeader("X-XSRF-TOKEN", TOKEN);
      return request;
    };
  }
}
