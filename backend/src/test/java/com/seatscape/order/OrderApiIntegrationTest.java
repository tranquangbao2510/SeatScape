package com.seatscape.order;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.seatscape.TestDatabase;
import com.seatscape.account.LoggedInUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class OrderApiIntegrationTest {

  @Autowired MockMvcTester mvc;
  @Autowired JdbcClient jdbc;
  @Autowired UserDetailsService accounts;

  private LoggedInUser an;
  private LoggedInUser binh;
  private LoggedInUser admin;
  private long ordersOfAn;

  @BeforeEach
  void createOrders() {
    an = createUser("an@example.com", "USER");
    binh = createUser("binh@example.com", "USER");
    admin = createUser("admin@example.com", "ADMIN");
    ordersOfAn = createOrder(an);
    createOrder(binh);
  }

  @Test
  void everyoneSeesOnlyTheirOwnOrders() {
    var mine = get("/api/orders/me", an);
    assertThat(mine).bodyJson().extractingPath("$.length()").isEqualTo(1);
    assertThat(mine).bodyJson().extractingPath("$[0].email").isEqualTo("an@example.com");
    assertThat(mine).bodyJson().extractingPath("$[0].total").isEqualTo(160_000);

    assertThat(get("/api/orders/" + ordersOfAn, an)).hasStatusOk();
    assertThat(get("/api/orders/" + ordersOfAn, binh)).hasStatus(404);
    // Quản trị xem đơn qua API riêng, không đi đường của người mua.
    assertThat(get("/api/orders/" + ordersOfAn, admin)).hasStatus(404);
  }

  @Test
  void guestsSeeNoOrders() {
    assertThat(mvc.get().uri("/api/orders/me")).hasStatus(401);
    assertThat(mvc.get().uri("/api/orders/" + ordersOfAn)).hasStatus(401);
  }

  @Test
  void adminsSeeAllOrdersAndUsersDoNot() {
    assertThat(get("/api/admin/orders", admin))
        .bodyJson()
        .extractingPath("$.length()")
        .isEqualTo(2);
    assertThat(get("/api/admin/orders", an)).hasStatus(403);
  }

  private MvcTestResult get(String path, LoggedInUser user) {
    return mvc.get().uri(path).with(user(user)).exchange();
  }

  private LoggedInUser createUser(String email, String role) {
    jdbc.sql("INSERT INTO users (email, password_hash, role) VALUES (:email, 'x', :role)")
        .param("email", email)
        .param("role", role)
        .update();
    return (LoggedInUser) accounts.loadUserByUsername(email);
  }

  private long createOrder(LoggedInUser user) {
    return jdbc.sql(
            """
            INSERT INTO orders (user_id, session_id, status, total, idempotency_key)
            SELECT :user, min(id), 'PAID', 160000, 'k' FROM event_sessions
            RETURNING id
            """)
        .param("user", user.getId())
        .query(Long.class)
        .single();
  }
}
