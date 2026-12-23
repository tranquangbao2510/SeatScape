package com.seatscape.account;

import static org.assertj.core.api.Assertions.assertThat;

import com.seatscape.limit.CallLimiter.Limit;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

class LoginAttemptsTest {

  private Instant now = Instant.parse("2026-12-24T00:00:00Z");

  /** Một người 2 lần mỗi 15 phút, một tài khoản 5 lần mỗi giờ, một địa chỉ 6 lần mỗi 15 phút. */
  private final LoginAttempts attempts =
      new LoginAttempts(
          new LoginLimits(
              new Limit(2, Duration.ofMinutes(15)),
              new Limit(5, Duration.ofHours(1)),
              new Limit(6, Duration.ofMinutes(15))),
          () -> now);

  private boolean isAllowed(String email, String address) {
    return attempts.tryLogin(email, address).isEmpty();
  }

  @Test
  void blocksOneAddressWithoutBlockingTheOwnerElsewhere() {
    assertThat(isAllowed("an@example.com", "1.1.1.1")).isTrue();
    assertThat(isAllowed("an@example.com", "1.1.1.1")).isTrue();
    assertThat(attempts.tryLogin(" AN@example.com", "1.1.1.1")).contains(Duration.ofMinutes(15));

    assertThat(isAllowed("an@example.com", "2.2.2.2")).isTrue();
    now = now.plus(Duration.ofMinutes(15));
    assertThat(isAllowed("an@example.com", "1.1.1.1")).isTrue();
  }

  @Test
  void manyAddressesCannotShareTheGuessing() {
    for (int i = 0; i < 5; i++) assertThat(isAllowed("an@example.com", "1.1.1." + i)).isTrue();

    assertThat(attempts.tryLogin("an@example.com", "1.1.1.9")).contains(Duration.ofHours(1));
    // Lần bị chặn không tính vào lượt riêng của địa chỉ đó.
    now = now.plus(Duration.ofHours(1));
    assertThat(isAllowed("an@example.com", "1.1.1.9")).isTrue();
    assertThat(isAllowed("an@example.com", "1.1.1.9")).isTrue();
  }

  /** Lấy một mật khẩu hay gặp thử lần lượt từng tài khoản. */
  @Test
  void oneAddressCannotTryEveryAccount() {
    for (int i = 0; i < 6; i++) assertThat(isAllowed(i + "@example.com", "1.1.1.1")).isTrue();

    assertThat(isAllowed("7@example.com", "1.1.1.1")).isFalse();
    assertThat(isAllowed("7@example.com", "2.2.2.2")).isTrue();
  }

  @Test
  void ownAccountDoesNotBuyMoreGuesses() {
    int guesses = 0;
    for (int i = 0; i < 20; i++) {
      if (isAllowed(i + "@example.com", "1.1.1.1")) guesses++;
      if (isAllowed("ke-do@example.com", "1.1.1.1")) {
        attempts.succeeded("ke-do@example.com", "1.1.1.1");
      }
    }
    assertThat(guesses).isEqualTo(6);
  }

  @Test
  void loggingInManyTimesIsFine() {
    for (int i = 0; i < 50; i++) {
      assertThat(isAllowed("an@example.com", "1.1.1.1")).isTrue();
      attempts.succeeded("an@example.com", "1.1.1.1");
    }
  }

  @Test
  void guessingAllAtOnceDoesNotHelp() throws Exception {
    try (ExecutorService threads = Executors.newVirtualThreadPerTaskExecutor()) {
      List<Callable<Boolean>> guesses =
          IntStream.range(0, 200)
              .<Callable<Boolean>>mapToObj(i -> () -> isAllowed("an@example.com", "1.1.1.1"))
              .toList();
      int allowed = 0;
      for (Future<Boolean> guess : threads.invokeAll(guesses)) if (guess.get()) allowed++;
      assertThat(allowed).isEqualTo(2);
    }
  }
}
