package com.seatscape.account;

import static org.assertj.core.api.Assertions.assertThat;

import com.seatscape.TestDatabase;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/** Không dùng {@code @Transactional}, lý do như ở {@link AdminAccountIntegrationTest}. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
class StaffApiIntegrationTest {

  private static final String PASSWORD = "mat-khau-thu";
  private static final String STAFF = "/api/admin/staff";
  private static final String AT_DOOR = "/api/admin/sessions/at-door";

  @Autowired MockMvcTester mvc;
  @Autowired JdbcClient jdbc;
  @Autowired AccountRepository accounts;
  @Autowired PasswordEncoder passwordEncoder;
  @Autowired RequestMappingHandlerMapping requestMappingHandlerMapping;

  private Browser admin;
  private Browser binh;

  @BeforeEach
  void logIn() {
    seedAdmin("admin@example.com");
    admin = new Browser(mvc);
    admin.login("admin@example.com", PASSWORD);
    binh = new Browser(mvc);
    binh.register("binh@example.com", PASSWORD);
    binh.login("binh@example.com", PASSWORD);
  }

  @AfterEach
  void removeAccounts() {
    jdbc.sql("DELETE FROM users").update();
    jdbc.sql("DELETE FROM spring_session").update();
  }

  @Test
  void theAdminGrantsAndRevokesAccessToTheDoor() {
    assertThat(binh.send(mvc.get().uri(AT_DOOR))).hasStatus(403);
    assertThat(staff()).isEqualTo("[]");

    assertThat(grant(admin, " Binh@Example.com")).hasStatus(400);
    assertThat(grant(admin, "Binh@Example.com")).hasStatusOk();
    assertThat(staff()).contains("binh@example.com").doesNotContain("admin@", "hash", "bcrypt");
    // Vai trò được chép vào phiên lúc đăng nhập, nên phải đăng nhập lại.
    assertThat(binh.send(mvc.get().uri(AT_DOOR))).hasStatus(401);
    assertThat(binh.login("binh@example.com", PASSWORD))
        .bodyJson()
        .extractingPath("$.role")
        .isEqualTo("STAFF");
    assertThat(binh.send(mvc.get().uri(AT_DOOR))).hasStatusOk();

    // Cấp lần nữa thì không đuổi người đang đứng soát vé ra.
    assertThat(grant(admin, "binh@example.com")).hasStatusOk();
    assertThat(binh.send(mvc.get().uri(AT_DOOR))).hasStatusOk();

    assertThat(revoke(admin, "binh@example.com")).hasStatusOk();
    assertThat(binh.send(mvc.get().uri(AT_DOOR))).hasStatus(401);
    binh.login("binh@example.com", PASSWORD);
    assertThat(binh.send(mvc.get().uri(AT_DOOR))).hasStatus(403);
    assertThat(staff()).isEqualTo("[]");
  }

  /** Đi qua mọi API quản trị đang có, để API thêm sau này không vô tình mở cho nhân viên. */
  @Test
  void staffReachNothingElseInTheAdminApi() {
    makeStaff();
    List<String> open =
        List.of("/api/admin/sessions/at-door", "/api/admin/sessions/{id}/check-ins");
    int closed = 0;
    for (var mapping : requestMappingHandlerMapping.getHandlerMethods().keySet()) {
      for (String pattern : mapping.getPatternValues()) {
        if (!pattern.startsWith("/api/admin/") || open.contains(pattern)) continue;
        for (var method : mapping.getMethodsCondition().getMethods()) {
          String path = pattern.replaceAll("\\{\\w+}", "1");
          var answer = binh.send(mvc.method(HttpMethod.valueOf(method.name())).uri(path));
          assertThat(answer).as(method + " " + path).hasStatus(403);
          closed++;
        }
      }
    }
    // Suất, đơn, thống kê, ba API sơ đồ sân, ba API nhân viên.
    assertThat(closed).isGreaterThanOrEqualTo(9);
    assertThat(binh.send(mvc.get().uri("/api/admin/x"))).hasStatus(403);
    assertThat(binh.send(mvc.get().uri("/api/admin/sessions/1"))).hasStatus(403);
  }

  @Test
  void staffCannotGrantOrRevokeAnyone() {
    makeStaff();
    new Browser(mvc).register("chi@example.com", PASSWORD);

    assertThat(grant(binh, "chi@example.com")).hasStatus(403);
    assertThat(revoke(binh, "binh@example.com")).hasStatus(403);
    assertThat(roleOf("chi@example.com")).isEqualTo("USER");
    assertThat(roleOf("binh@example.com")).isEqualTo("STAFF");
  }

  @Test
  void onlyBuyersCanBecomeStaff() {
    assertThat(grant(admin, "khong-co@example.com")).hasStatus(404);
    assertThat(grant(admin, "admin@example.com")).hasStatus(409);
    assertThat(revoke(admin, "admin@example.com")).hasStatusOk();
    assertThat(roleOf("admin@example.com")).isEqualTo("ADMIN");
    // Quản trị không bị đăng xuất vì hai lần gọi trên.
    assertThat(admin.send(mvc.get().uri(STAFF))).hasStatusOk();
    assertThat(roleOf("binh@example.com")).isEqualTo("USER");
  }

  /** Như khi gỡ quyền lúc người đó đang đăng nhập dở: phiên ghi sau nên không bị xoá. */
  @Test
  void aSessionThatOutlivesTheRoleIsClosed() {
    makeStaff();
    jdbc.sql("UPDATE users SET role = 'USER' WHERE email = 'binh@example.com'").update();

    assertThat(binh.send(mvc.get().uri(AT_DOOR))).hasStatus(401);
    assertThat(binh.me()).bodyJson().extractingPath("$.user").isNull();
    assertThat(
            jdbc.sql(
                    "SELECT count(*) FROM spring_session WHERE principal_name = 'binh@example.com'")
                .query(Integer.class)
                .single())
        .isZero();
    assertThat(binh.login("binh@example.com", PASSWORD))
        .bodyJson()
        .extractingPath("$.role")
        .isEqualTo("USER");
  }

  /** Gỡ quyền ở nhiều thời điểm khác nhau trong lúc đăng nhập, không lần nào được giữ quyền. */
  @Test
  void revokingDuringALoginAlwaysWins() throws Exception {
    for (int delay = 0; delay <= 120; delay += 10) {
      assertThat(grant(admin, "binh@example.com")).hasStatusOk();
      var login = CompletableFuture.supplyAsync(() -> binh.login("binh@example.com", PASSWORD));
      Thread.sleep(delay);
      assertThat(revoke(admin, "binh@example.com")).hasStatusOk();
      assertThat(login.get()).hasStatusOk();

      int status = binh.send(mvc.get().uri(AT_DOOR)).getResponse().getStatus();
      assertThat(status).as("gỡ sau %d ms", delay).isIn(401, 403);
    }
  }

  @Test
  void changingTheAdminKeepsTheStaff() {
    makeStaff();
    seedAdmin("new@example.com");
    assertThat(roleOf("binh@example.com")).isEqualTo("STAFF");
    assertThat(binh.send(mvc.get().uri(AT_DOOR))).hasStatusOk();
  }

  private void makeStaff() {
    assertThat(grant(admin, "binh@example.com")).hasStatusOk();
    binh.login("binh@example.com", PASSWORD);
  }

  private MvcTestResult grant(Browser browser, String email) {
    return browser.send(
        mvc.post()
            .uri(STAFF)
            .contentType(MediaType.APPLICATION_JSON)
            .content("{\"email\": \"%s\"}".formatted(email)));
  }

  private MvcTestResult revoke(Browser browser, String email) {
    long id =
        jdbc.sql("SELECT id FROM users WHERE email = :email")
            .param("email", email)
            .query(Long.class)
            .single();
    return browser.send(mvc.delete().uri(STAFF + "/" + id));
  }

  private String staff() {
    var answer = admin.send(mvc.get().uri(STAFF));
    assertThat(answer).hasStatusOk();
    return new String(answer.getResponse().getContentAsByteArray());
  }

  private String roleOf(String email) {
    return jdbc.sql("SELECT role FROM users WHERE email = :email")
        .param("email", email)
        .query(String.class)
        .single();
  }

  private void seedAdmin(String email) {
    new AdminAccountSeeder(accounts, passwordEncoder, email, PASSWORD).run(null);
  }
}
