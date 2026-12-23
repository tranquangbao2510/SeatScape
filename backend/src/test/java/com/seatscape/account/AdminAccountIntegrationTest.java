package com.seatscape.account;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.seatscape.TestDatabase;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

/**
 * Không dùng {@code @Transactional}: Spring Session ghi phiên trong giao dịch riêng, nên việc xoá
 * phiên phải được commit thật, không thì hai bên chờ nhau mãi.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
class AdminAccountIntegrationTest {

  private static final String PASSWORD = "mat-khau-thu";

  @Autowired MockMvcTester mvc;
  @Autowired JdbcClient jdbc;
  @Autowired AccountRepository accounts;
  @Autowired PasswordEncoder passwordEncoder;

  @AfterEach
  void removeAccounts() {
    jdbc.sql("DELETE FROM users").update();
    jdbc.sql("DELETE FROM spring_session").update();
  }

  @Test
  void theAdminAccountTakesOverAnEmailSomeoneRegisteredFirst() {
    var stranger = new Browser(mvc);
    stranger.register("admin@example.com", "mat-khau-nguoi-la");

    stranger.login("admin@example.com", "mat-khau-nguoi-la");
    seedAdmin("Admin@Example.com", PASSWORD);

    // Phiên mở từ trước cũng phải hết hiệu lực, không chỉ mật khẩu cũ.
    assertThat(stranger.me()).bodyJson().extractingPath("$.user").isNull();
    assertThat(stranger.login("admin@example.com", "mat-khau-nguoi-la")).hasStatus(401);
    assertThat(stranger.login("admin@example.com", PASSWORD))
        .bodyJson()
        .extractingPath("$.role")
        .isEqualTo("ADMIN");
  }

  @Test
  void changingTheAdminSettingsRemovesTheOldAdminAtOnce() {
    seedAdmin("old@example.com", PASSWORD);
    var old = new Browser(mvc);
    old.login("old@example.com", PASSWORD);

    // Khởi động lại mà không đổi gì thì vẫn còn đăng nhập.
    seedAdmin("old@example.com", PASSWORD);
    assertThat(old.send(mvc.get().uri("/api/admin/orders"))).hasStatusOk();

    seedAdmin("new@example.com", PASSWORD);
    assertThat(old.send(mvc.get().uri("/api/admin/orders"))).hasStatus(401);
    old.me();
    old.login("old@example.com", PASSWORD);
    assertThat(old.send(mvc.get().uri("/api/admin/orders"))).hasStatus(403);

    seedAdmin("", "");
    var recent = new Browser(mvc);
    recent.login("new@example.com", PASSWORD);
    assertThat(recent.send(mvc.get().uri("/api/admin/orders"))).hasStatus(403);
  }

  @Test
  void adminSettingsMustBeCompleteOrAbsent() {
    seedAdmin("", "");
    assertThat(jdbc.sql("SELECT count(*) FROM users").query(Long.class).single()).isZero();

    assertThatThrownBy(() -> seedAdmin("admin@example.com", ""))
        .hasMessageContaining("ADMIN_PASSWORD");
    assertThatThrownBy(() -> seedAdmin("", PASSWORD)).hasMessageContaining("ADMIN_EMAIL");
  }

  private void seedAdmin(String email, String password) {
    new AdminAccountSeeder(accounts, passwordEncoder, email, password).run(null);
  }
}
