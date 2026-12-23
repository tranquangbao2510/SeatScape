package com.seatscape.account;

import com.seatscape.account.AccountController.AccountResponse;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.CsrfConfigurer;
import org.springframework.security.config.annotation.web.configurers.RequestCacheConfigurer;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;
import tools.jackson.databind.json.JsonMapper;

/** Ai được gọi API nào. API mới mà quên khai ở đây thì mặc định phải đăng nhập mới gọi được. */
@Configuration(proxyBeanMethods = false)
class SecurityConfig {

  @Bean
  SecurityFilterChain securityFilterChain(HttpSecurity http, JsonMapper json) {
    http.authorizeHttpRequests(requests ->
            requests
                // Trang báo lỗi của Spring. Yêu cầu gốc đã được kiểm tra quyền rồi.
                .dispatcherTypeMatchers(DispatcherType.ERROR)
                .permitAll()
                .requestMatchers("/api/admin/**")
                .hasRole(Role.ADMIN.name())
                .requestMatchers(
                    HttpMethod.GET,
                    "/api/health",
                    "/api/auth/me",
                    "/api/events/**",
                    "/api/sessions/*",
                    "/api/sessions/*/layout",
                    "/api/sessions/*/prices",
                    "/api/sessions/*/availability",
                    "/api/advisor",
                    "/api/venues/*/layout")
                .permitAll()
                .requestMatchers(
                    HttpMethod.POST,
                    "/api/auth/register",
                    "/api/sessions/*/recommendations",
                    "/api/advisor/parse")
                .permitAll()
                .anyRequest()
                .authenticated())
        // Trình duyệt phải gửi lại mã trong cookie XSRF-TOKEN, trang web khác không đọc được mã
        // này.
        .csrf(CsrfConfigurer::spa)
        .formLogin(login ->
            login
                .loginProcessingUrl("/api/auth/login")
                .usernameParameter("email")
                .successHandler((request, response, user) -> writeAccount(response, user, json))
                .failureHandler(
                    (request, response, e) -> response.sendError(HttpStatus.UNAUTHORIZED.value()))
                .permitAll())
        .logout(logout ->
            logout
                .logoutUrl("/api/auth/logout")
                .logoutSuccessHandler(
                    new HttpStatusReturningLogoutSuccessHandler(HttpStatus.NO_CONTENT)))
        // Đây là API nên trả 401, không chuyển tới trang đăng nhập và không nhớ trang đang xem dở.
        .exceptionHandling(errors ->
            errors.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
        .requestCache(RequestCacheConfigurer::disable);
    return http.build();
  }

  /** bcrypt. Mã băm có ghi tên thuật toán ở đầu nên sau này đổi được mà mật khẩu cũ vẫn dùng. */
  @Bean
  PasswordEncoder passwordEncoder() {
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();
  }

  private static void writeAccount(
      HttpServletResponse response, Authentication authentication, JsonMapper json)
      throws IOException {
    response.setContentType(MediaType.APPLICATION_JSON_VALUE);
    LoggedInUser user = (LoggedInUser) authentication.getPrincipal();
    json.writeValue(response.getOutputStream(), AccountResponse.of(user));
  }
}
