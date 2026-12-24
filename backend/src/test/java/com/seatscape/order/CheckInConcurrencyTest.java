package com.seatscape.order;

import static com.seatscape.Crowd.race;
import static org.assertj.core.api.Assertions.assertThat;

import com.seatscape.Crowd;
import com.seatscape.TestDatabase;
import com.seatscape.account.LoggedInUser;
import com.seatscape.event.HoldRepository;
import com.seatscape.order.CheckInService.CheckIn;
import com.seatscape.order.CheckInService.Result;
import com.seatscape.order.OrderService.Purchase;
import com.seatscape.order.OrderService.SimulatedPayment;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.userdetails.UserDetailsService;

/**
 * Nhiều cửa cùng quét một vé, ví dụ một người gửi ảnh vé cho cả nhóm. Không dùng
 * {@code @Transactional}: mỗi lần quét phải có giao dịch riêng, nên test tự dọn dữ liệu.
 */
@SpringBootTest
@Import({TestDatabase.class, Crowd.class})
class CheckInConcurrencyTest {

  @Autowired CheckInService checkIns;
  @Autowired TicketReturnRepository returns;
  @Autowired HoldRepository holds;
  @Autowired OrderService orders;
  @Autowired JdbcClient jdbc;
  @Autowired UserDetailsService accounts;

  private long session;
  private long user;
  private String code;

  @BeforeEach
  void buyATicket() {
    session = jdbc.sql("SELECT min(id) FROM event_sessions").query(Long.class).single();
    long seat =
        jdbc.sql("SELECT min(seat_id) FROM session_seats WHERE session_id = :id")
            .param("id", session)
            .query(Long.class)
            .single();
    jdbc.sql("INSERT INTO users (email, password_hash) VALUES ('soat-ve@example.com', 'x')")
        .update();
    user = ((LoggedInUser) accounts.loadUserByUsername("soat-ve@example.com")).getId();
    var hold = holds.hold(session, user, Set.of(seat)).orElseThrow().myHold();
    var purchase =
        new Purchase(session, hold.seatIds(), hold.total(), "k", SimulatedPayment.SUCCESS);
    code = orders.buy(user, purchase).orElseThrow().tickets().getFirst().qrToken().toString();
  }

  @AfterEach
  void cleanUp() {
    jdbc.sql("DELETE FROM ticket_returns").update();
    jdbc.sql("DELETE FROM tickets").update();
    jdbc.sql(
            """
            UPDATE session_seats SET status = 'AVAILABLE', order_id = NULL WHERE status = 'SOLD'
            """)
        .update();
    jdbc.sql("DELETE FROM orders").update();
    jdbc.sql("DELETE FROM users WHERE email = 'soat-ve@example.com'").update();
  }

  @Test
  void the200ScansOfOneTicketLetExactlyOnePersonIn() throws Exception {
    List<CheckIn> answers =
        race(Collections.nCopies(200, () -> checkIns.checkIn(session, code, user).orElseThrow()));

    assertThat(answers).extracting(CheckIn::result).containsOnlyOnce(Result.ADMITTED);
    assertThat(answers)
        .filteredOn(answer -> answer.result() != Result.ADMITTED)
        .hasSize(199)
        .allSatisfy(answer -> {
          assertThat(answer.result()).isEqualTo(Result.ALREADY_USED);
          assertThat(answer.ticket().usedAt()).isNotNull();
          assertThat(answer.attendance().admitted()).isEqualTo(1);
        });
  }

  /** Trả được hai lần là nhật ký có hai dòng cho một lần quét nhầm. */
  @Test
  void the50ReturnsOfOneScanGiveTheTicketBackOnce() throws Exception {
    var ticket = checkIns.checkIn(session, code, user).orElseThrow().ticket();

    List<Boolean> answers =
        race(
            Collections.nCopies(
                50, () -> returns.giveBack(session, ticket.id(), ticket.usedAt(), "Nhầm", user)));

    assertThat(answers).containsOnlyOnce(true);
    assertThat(returns.findLog(session).orElseThrow().returned()).hasSize(1);
    assertThat(checkIns.checkIn(session, code, user).orElseThrow().result())
        .isEqualTo(Result.ADMITTED);
  }
}
