package com.seatscape.account;

import com.seatscape.account.AccountController.AccountResponse;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.InstantSource;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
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
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import tools.jackson.databind.json.JsonMapper;

/** Ai được gọi API nào. API mới mà quên khai ở đây thì mặc định phải đăng nhập mới gọi được. */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(LoginLimits.class)
class SecurityConfig {

  private static final String LOGIN = "/api/auth/login";

  @Bean
  SecurityFilterChain securityFilterChain(
      HttpSecurity http, JsonMapper json, LoginLimits limits, AccountRepository accounts) {
    var attempts = new LoginAttempts(limits, InstantSource.system());
    http.authorizeHttpRequests(requests ->
            requests
                // Trang báo lỗi của Spring. Yêu cầu gốc đã được kiểm tra quyền rồi.
                .dispatcherTypeMatchers(DispatcherType.ERROR)
                .permitAll()
                // Phải đứng trước dòng /api/admin/** ở dưới, vì dòng nào khớp trước thì dùng dòng
                // đó.
                .requestMatchers("/api/admin/sessions/at-door", "/api/admin/sessions/*/check-ins")
                .hasAnyRole(Role.ADMIN.name(), Role.STAFF.name())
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
                .loginProcessingUrl(LOGIN)
                .usernameParameter("email")
                .successHandler((request, response, user) -> {
                  attempts.succeeded(user.getName(), request.getRemoteAddr());
                  writeAccount(response, user, json);
                })
                .failureHandler(
                    (request, response, e) -> response.sendError(HttpStatus.UNAUTHORIZED.value()))
                .permitAll())
        .addFilterBefore(
            new LoginAttemptFilter(
                PathPatternRequestMatcher.pathPattern(HttpMethod.POST, LOGIN), attempts, json),
            UsernamePasswordAuthenticationFilter.class)
        .addFilterBefore(new CurrentRoleFilter(accounts), AnonymousAuthenticationFilter.class)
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
