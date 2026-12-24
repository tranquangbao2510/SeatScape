package com.seatscape.account;

import static org.assertj.core.api.Assertions.assertThat;

import com.seatscape.TestDatabase;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.transaction.annotation.Transactional;

/** Đi qua đúng cookie và mã CSRF như trình duyệt thật, không dùng người đăng nhập giả. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class AccountApiIntegrationTest {

  private static final String PASSWORD = "mat-khau-thu";

  @Autowired MockMvcTester mvc;
  @Autowired JdbcClient jdbc;
  @Autowired AccountRepository accounts;
  @Autowired PasswordEncoder passwordEncoder;

  @Test
  void registersLogsInAndLogsOut() {
    var browser = new Browser(mvc);
    assertThat(browser.register("Bao@Example.com", PASSWORD)).hasStatus(201);
    assertThat(browser.me()).bodyJson().extractingPath("$.user").isNull();

    var login = browser.login("bao@example.com", PASSWORD);
    assertThat(login).hasStatusOk();
    assertThat(login).bodyJson().extractingPath("$.email").isEqualTo("bao@example.com");
    assertThat(login).bodyJson().extractingPath("$.role").isEqualTo("USER");
    assertThat(browser.me()).bodyJson().extractingPath("$.user.email").isEqualTo("bao@example.com");

    // Không hỏi lại /me: mã CSRF mới phải có sẵn ngay sau khi đăng nhập.
    assertThat(browser.logout()).hasStatus(204);
    assertThat(browser.me()).bodyJson().extractingPath("$.user").isNull();
  }

  @Test
  void eachLoginGetsANewSessionId() {
    var browser = new Browser(mvc);
    browser.register("a@example.com", PASSWORD);
    browser.login("a@example.com", PASSWORD);

    String firstId = browser.cookies.get("SESSION").getValue();
    browser.login("a@example.com", PASSWORD);
    assertThat(browser.cookies.get("SESSION").getValue()).isNotEqualTo(firstId);
  }

  @Test
  void storesOnlyAHashOfThePassword() {
    var browser = new Browser(mvc);
    browser.register("a@example.com", PASSWORD);
    browser.register("b@example.com", PASSWORD);

    String hash = hashOf("a@example.com");
    assertThat(hash).startsWith("{bcrypt}").doesNotContain(PASSWORD);
    // Hai người trùng mật khẩu vẫn ra hai mã băm khác nhau.
    assertThat(hashOf("b@example.com")).isNotEqualTo(hash);

    browser.login("a@example.com", PASSWORD);
    byte[] session =
        jdbc.sql(
                """
                SELECT attribute_bytes
                FROM spring_session_attributes
                JOIN spring_session ON primary_id = session_primary_id
                WHERE session_id = :id AND attribute_name = 'SPRING_SECURITY_CONTEXT'
                """)
            .param("id", browser.sessionId())
            .query(byte[].class)
            .single();
    assertThat(new String(session, StandardCharsets.ISO_8859_1))
        .contains("a@example.com")
        .doesNotContain("bcrypt");
  }

  @Test
  void rejectsWrongPasswordAndUnknownEmailTheSameWay() {
    var browser = new Browser(mvc);
    browser.register("a@example.com", PASSWORD);

    assertThat(browser.login("a@example.com", "sai-mat-khau")).hasStatus(401);
    assertThat(browser.login("khong-co@example.com", PASSWORD)).hasStatus(401);
    assertThat(browser.me()).bodyJson().extractingPath("$.user").isNull();
  }

  /** Đúng mật khẩu cũng phải chờ, nếu không thì người dò vẫn biết lần nào trúng. */
  @Test
  void makesYouWaitAfterFiveWrongPasswords() {
    var guesser = new Browser(mvc, "10.0.0.1");
    guesser.register("a@example.com", PASSWORD);
    for (int i = 0; i < 5; i++) {
      assertThat(guesser.login("a@example.com", "sai-lan-" + i)).hasStatus(401);
    }

    var refused = guesser.login("A@Example.com ", PASSWORD);
    assertThat(refused).hasStatus(429);
    assertThat(refused).bodyJson().extractingPath("$.status").isEqualTo(429);
    assertThat(Integer.parseInt(refused.getResponse().getHeader("Retry-After")))
        .isBetween(14 * 60, 15 * 60);
    assertThat(guesser.me()).bodyJson().extractingPath("$.user").isNull();

    // Chủ tài khoản ở máy khác vẫn vào được.
    assertThat(new Browser(mvc, "10.0.0.2").login("a@example.com", PASSWORD)).hasStatusOk();
  }

  @Test
  void limitsUnknownEmailsTheSameWay() {
    var guesser = new Browser(mvc, "10.0.0.3");
    for (int i = 0; i < 5; i++) {
      assertThat(guesser.login("khong-co@example.com", PASSWORD)).hasStatus(401);
    }
    assertThat(guesser.login("khong-co@example.com", PASSWORD)).hasStatus(429);
  }

  @Test
  void loggingInStartsTheCountAgain() {
    var browser = new Browser(mvc, "10.0.0.4");
    browser.register("a@example.com", PASSWORD);
    for (int round = 0; round < 3; round++) {
      for (int i = 0; i < 4; i++) {
        assertThat(browser.login("a@example.com", "sai-mat-khau")).hasStatus(401);
      }
      assertThat(browser.login("a@example.com", PASSWORD)).hasStatusOk();
    }
  }

  @Test
  void rejectsAnEmailThatIsTakenWhateverTheCase() {
    var browser = new Browser(mvc);
    browser.register("a@example.com", PASSWORD);

    assertThat(browser.register("A@Example.com", "mat-khau-khac")).hasStatus(409);
    assertThat(browser.login("a@example.com", PASSWORD)).hasStatusOk();
  }

  @Test
  void rejectsInvalidRegistrations() {
    var browser = new Browser(mvc);
    assertThat(browser.register("khong-phai-email", PASSWORD)).hasStatus(400);
    assertThat(browser.register("", PASSWORD)).hasStatus(400);
    assertThat(browser.register("a@example.com", "1234567")).hasStatus(400);
    // 25 chữ "ố" là 75 byte, bcrypt chỉ nhận 72.
    assertThat(browser.register("a@example.com", "ố".repeat(25))).hasStatus(400);
    assertThat(browser.register("a@example.com", "ố".repeat(24))).hasStatus(201);
  }

  @Test
  void limitsHowManyAccountsOneAddressCreates() {
    var spammer = new Browser(mvc, "10.0.0.5");
    for (int i = 0; i < 30; i++) {
      assertThat(spammer.register("a%d@example.com".formatted(i), PASSWORD)).hasStatus(201);
    }

    var refused = spammer.register("a30@example.com", PASSWORD);
    assertThat(refused).hasStatus(429);
    assertThat(Integer.parseInt(refused.getResponse().getHeader("Retry-After")))
        .isBetween(14 * 60, 15 * 60);
    assertThat(
            jdbc.sql("SELECT count(*) FROM users WHERE email = 'a30@example.com'")
                .query(Integer.class)
                .single())
        .isZero();

    assertThat(new Browser(mvc, "10.0.0.6").register("a30@example.com", PASSWORD)).hasStatus(201);
  }

  @Test
  void nobodyCanRegisterAsAdmin() {
    var browser = new Browser(mvc);
    var response =
        browser.send(
            mvc.post()
                .uri("/api/auth/register")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """
                    {"email": "a@example.com", "password": "%s", "role": "ADMIN"}
                    """
                        .formatted(PASSWORD)));

    assertThat(response).hasStatus(201);
    assertThat(browser.login("a@example.com", PASSWORD))
        .bodyJson()
        .extractingPath("$.role")
        .isEqualTo("USER");
  }

  @Test
  void rejectsRequestsWithoutTheCsrfToken() {
    assertThat(
            mvc.post()
                .uri("/api/auth/login")
                .param("email", "a@example.com")
                .param("password", PASSWORD))
        .hasStatus(403);
  }

  @Test
  void onlyAdminsReachTheAdminApi() {
    var browser = new Browser(mvc);
    for (String path : new String[] {"/api/admin/sessions", "/api/admin/orders", "/api/admin/x"}) {
      assertThat(browser.send(mvc.get().uri(path))).hasStatus(401);
    }

    browser.register("a@example.com", PASSWORD);
    browser.login("a@example.com", PASSWORD);
    for (String path : new String[] {"/api/admin/sessions", "/api/admin/orders", "/api/admin/x"}) {
      assertThat(browser.send(mvc.get().uri(path))).hasStatus(403);
    }

    var admin = new Browser(mvc);
    seedAdmin("admin@example.com", PASSWORD);
    admin.login("admin@example.com", PASSWORD);
    assertThat(admin.send(mvc.get().uri("/api/admin/sessions"))).hasStatusOk();
    assertThat(admin.send(mvc.get().uri("/api/admin/orders"))).hasStatusOk();
  }

  @Test
  void anUndeclaredApiNeedsALogin() {
    assertThat(mvc.get().uri("/api/chua-khai-bao")).hasStatus(401);
  }

  private void seedAdmin(String email, String password) {
    new AdminAccountSeeder(accounts, passwordEncoder, email, password).run(null);
  }

  private String hashOf(String email) {
    return jdbc.sql("SELECT password_hash FROM users WHERE email = :email")
        .param("email", email)
        .query(String.class)
        .single();
  }
}
