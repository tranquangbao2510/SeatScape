package com.seatscape.account;

import com.seatscape.limit.TooManyCallsException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import java.util.Optional;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.json.JsonMapper;

/**
 * Đứng ngay trước phần kiểm tra mật khẩu. Sai quá nhiều lần thì trả 429, không xem mật khẩu nữa.
 */
class LoginAttemptFilter extends OncePerRequestFilter {

  private final RequestMatcher isLogin;
  private final LoginAttempts attempts;
  private final JsonMapper json;

  LoginAttemptFilter(RequestMatcher isLogin, LoginAttempts attempts, JsonMapper json) {
    this.isLogin = isLogin;
    this.attempts = attempts;
    this.json = json;
  }

  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    return !isLogin.matches(request);
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String email = request.getParameter("email");
    Optional<Duration> wait =
        attempts.tryLogin(email == null ? "" : email, request.getRemoteAddr());
    if (wait.isEmpty()) {
      chain.doFilter(request, response);
      return;
    }
    ResponseEntity<ProblemDetail> refusal = new TooManyCallsException(wait.get()).toResponse();
    response.setStatus(refusal.getStatusCode().value());
    response.setHeader(
        HttpHeaders.RETRY_AFTER, refusal.getHeaders().getFirst(HttpHeaders.RETRY_AFTER));
    response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
    json.writeValue(response.getOutputStream(), refusal.getBody());
  }
}
