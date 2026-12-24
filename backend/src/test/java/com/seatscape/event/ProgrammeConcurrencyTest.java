package com.seatscape.event;

import static org.assertj.core.api.Assertions.assertThat;

import com.seatscape.Crowd;
import com.seatscape.TestDatabase;
import com.seatscape.event.EventFile.Price;
import com.seatscape.event.HoldRepository.NotOnSaleException;
import com.seatscape.event.ProgrammeController.EventInfo;
import com.seatscape.event.ProgrammeController.NewSessions;
import com.seatscape.event.ProgrammeController.SessionInfo;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Callable;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/** Nhiều người cùng lúc: quản trị sửa lịch, khách giữ ghế. */
@SpringBootTest
@Import({TestDatabase.class, Crowd.class})
class ProgrammeConcurrencyTest {

  private static final LocalDate DAY = LocalDate.now(EventFile.VIETNAM).plusDays(60);
  private static final List<Price> PRICES = List.of(new Price("MAIN", null, 50_000L));

  @Autowired ProgrammeRepository programme;
  @Autowired EventRepository events;
  @Autowired HoldRepository holds;
  @Autowired JdbcClient jdbc;

  @Test
  void overlappingSessionsSentTogetherOnlyOneGetsTheRoom() throws Exception {
    List<Callable<Boolean>> requests = new ArrayList<>();
    long event = createEvent();
    for (int i = 0; i < 20; i++) {
      // Lệch nhau vài phút, nên ràng buộc trùng giờ của database không bắt được.
      LocalDateTime start = DAY.atTime(10, i);
      requests.add(() -> !isRejected(() -> add(event, start)));
    }

    assertThat(Crowd.race(requests)).containsOnlyOnce(true);
    assertThat(events.findById(event).orElseThrow().sessions()).hasSize(1);
  }

  /**
   * Dời hay xoá suất đúng lúc có người giữ ghế: chỉ một bên được, không ai giữ ghế ở suất đã đổi.
   */
  @Test
  void nobodyKeepsASeatInASessionThatMovedOrVanished() throws Exception {
    long event = createEvent();
    for (int round = 0; round < 20; round++) {
      LocalDateTime start = DAY.plusDays(1 + round).atTime(10, 0);
      add(event, start);
      long session = events.findById(event).orElseThrow().sessions().getLast().id();
      long seat = events.findPrices(session).getFirst().seatId();
      long buyer = createUser("%d@example.com".formatted(round));
      boolean isMoving = round % 2 == 0;
      Callable<Boolean> edit =
          () ->
              !isRejected(() -> {
                if (isMoving) {
                  programme.changeSession(
                      session, new SessionInfo("cinema-01", start.plusHours(2), null, PRICES));
                } else {
                  programme.deleteSession(session);
                }
              });
      Callable<Boolean> hold =
          () -> {
            try {
              return holds.hold(session, buyer, Set.of(seat)).isPresent();
            } catch (NotOnSaleException | IllegalArgumentException e) {
              return false;
            }
          };

      List<Boolean> results = Crowd.race(List.of(edit, hold));

      var after = events.findSession(session);
      if (!results.get(0)) {
        assertThat(results.get(1)).isTrue();
        assertThat(after.orElseThrow().startsAt())
            .isEqualTo(start.atZone(EventFile.VIETNAM).toInstant());
      } else if (!isMoving) {
        assertThat(results.get(1)).isFalse();
        assertThat(after).isEmpty();
      }
    }
  }

  /** Hẹn giờ mở bán đúng lúc có người giữ ghế: chưa mở bán thì không ai được giữ ghế. */
  @Test
  void nobodyHoldsASeatOnceTheOpeningIsPostponed() throws Exception {
    long event = createEvent();
    for (int round = 0; round < 20; round++) {
      LocalDateTime start = DAY.plusDays(30 + round).atTime(10, 0);
      add(event, start);
      long session = events.findById(event).orElseThrow().sessions().getLast().id();
      long seat = events.findPrices(session).getFirst().seatId();
      long buyer = createUser("cho-%d@example.com".formatted(round));
      var postponed = new SessionInfo("cinema-01", start, start.minusDays(1), PRICES);

      List<Boolean> results =
          Crowd.race(
              List.of(
                  () -> !isRejected(() -> programme.changeSession(session, postponed)),
                  () -> {
                    try {
                      return holds.hold(session, buyer, Set.of(seat)).isPresent();
                    } catch (NotOpenYetException e) {
                      return false;
                    }
                  }));

      assertThat(results).containsOnlyOnce(true);
      assertThat(events.findSession(session).orElseThrow().onSale()).isEqualTo(results.get(1));
    }
  }

  private void add(long event, LocalDateTime start) {
    programme.addSessions(event, new NewSessions("cinema-01", List.of(start), null, PRICES));
  }

  private static boolean isRejected(Runnable edit) {
    try {
      edit.run();
      return false;
    } catch (ProgrammeConflictException e) {
      return true;
    }
  }

  private long createEvent() {
    return programme.createEvent(new EventInfo("Phim thử", EventType.MOVIE, "Mô tả", 90));
  }

  private long createUser(String email) {
    return jdbc.sql("INSERT INTO users (email, password_hash) VALUES (:email, 'x') RETURNING id")
        .param("email", email)
        .query(Long.class)
        .single();
  }
}
