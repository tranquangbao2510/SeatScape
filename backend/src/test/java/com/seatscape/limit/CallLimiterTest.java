package com.seatscape.limit;

import static org.assertj.core.api.Assertions.assertThat;

import com.seatscape.limit.CallLimiter.Limit;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;

class CallLimiterTest {

  private Instant now = Instant.parse("2026-12-24T00:00:00Z");
  private final CallLimiter limiter =
      new CallLimiter(new Limit(2, Duration.ofMinutes(10)), () -> now);

  @Test
  void saysHowLongToWaitThenStartsAgain() {
    assertThat(limiter.tryCall("an")).isEmpty();
    now = now.plus(Duration.ofMinutes(4));
    assertThat(limiter.tryCall("an")).isEmpty();

    assertThat(limiter.tryCall("an")).contains(Duration.ofMinutes(6));
    assertThat(limiter.tryCall("binh")).isEmpty();

    // Bấm mãi trong lúc chờ không làm phải chờ lâu hơn.
    now = now.plus(Duration.ofMinutes(6));
    assertThat(limiter.tryCall("an")).isEmpty();
    assertThat(limiter.tryCall("an")).isEmpty();
    assertThat(limiter.tryCall("an")).contains(Duration.ofMinutes(10));
  }

  @Test
  void aCallCanBeGivenBack() {
    limiter.tryCall("an");
    limiter.tryCall("an");
    limiter.giveBack("an");
    limiter.giveBack("người lạ");

    assertThat(limiter.tryCall("an")).isEmpty();
    assertThat(limiter.tryCall("an")).isPresent();

    limiter.reset("an");
    assertThat(limiter.tryCall("an")).isEmpty();
  }

  @Test
  void forgetsThoseWhoseTimeIsUp() {
    for (int i = 0; i < 1000; i++) limiter.tryCall("khách " + i);
    now = now.plus(Duration.ofMinutes(5));
    limiter.tryCall("an");
    limiter.tryCall("khách 0");
    assertThat(limiter.size()).isEqualTo(1001);

    now = now.plus(Duration.ofMinutes(5));
    limiter.tryCall("binh");
    assertThat(limiter.size()).isEqualTo(2);
  }

  @Test
  void roundsTheWaitUpToWholeSeconds() {
    assertThat(retryAfter(Duration.ofMillis(1))).isEqualTo("1");
    assertThat(retryAfter(Duration.ofSeconds(60))).isEqualTo("60");
    assertThat(retryAfter(Duration.ofMillis(60_001))).isEqualTo("61");
  }

  private static String retryAfter(Duration wait) {
    return new TooManyCallsException(wait)
        .toResponse()
        .getHeaders()
        .getFirst(HttpHeaders.RETRY_AFTER);
  }
}
