package com.seatscape.advisor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.seatscape.advisor.WishParser.AiBusyException;
import com.seatscape.advisor.WishParser.AiUnavailableException;
import com.seatscape.limit.TooManyCallsException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.InstantSource;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;

class SentenceReaderTest {

  private static final ParsedWishes NOTHING =
      new ParsedWishes(null, null, null, true, DistancePreference.ANY, Set.of());

  /** 7 giờ sáng ở Mỹ, bờ Tây. */
  private Instant now = Instant.parse("2026-12-23T15:00:10Z");

  private final List<String> sent = new ArrayList<>();
  private final List<Duration> timeouts = new ArrayList<>();

  /** Các lần gọi đầu hỏng vì những lý do này, hết danh sách thì trả lời được. */
  private final Deque<AiUnavailableException> failures = new ArrayDeque<>();

  private SentenceReader reader(int perMinute, int perDay) {
    return reader(100, perMinute, perDay, Duration.ofSeconds(14));
  }

  /** Một lần gọi chờ tối đa 8 giây, nghỉ 1 phần nghìn giây trước khi gọi lại. */
  private SentenceReader reader(
      int totalPerMinute, int perMinute, int perDay, Duration totalTimeout) {
    Clock ticking = ((InstantSource) () -> now).withZone(ZoneOffset.UTC);
    WishParser parser =
        (sentence, timeout) -> {
          sent.add(sentence);
          timeouts.add(timeout);
          if (!failures.isEmpty()) throw failures.remove();
          return NOTHING;
        };
    return new SentenceReader(
        Optional.of(parser),
        new AiCallLimiter(totalPerMinute, perMinute, 4, perDay, ticking),
        Duration.ofSeconds(8),
        totalTimeout,
        Duration.ofMillis(1));
  }

  @Test
  void hidesContactsButKeepsMoney() {
    var reader = reader(100, 100);

    reader.read("4 vé 2000000, gọi 0912 345 678 hoặc +84912345678, an.b@example.com nhé", "an");
    reader.read("tổng 1.500.000đ, mỗi vé 0,5tr, 10000000", "an");
    reader.read("gọi (024) 1234 5678, tổng 200000đ,an@example.com", "an");

    assertThat(sent)
        .containsExactly(
            "4 vé 2000000, gọi [số điện thoại] hoặc [số điện thoại], [email] nhé",
            "tổng 1.500.000đ, mỗi vé 0,5tr, 10000000",
            "gọi [số điện thoại], tổng 200000đ,[email]");
  }

  @Test
  void limitsEachCallerPerMinute() {
    var reader = reader(2, 100);
    reader.read("a", "an");
    reader.read("a", "an");

    assertThatThrownBy(() -> reader.read("a", "an")).isInstanceOf(TooManyCallsException.class);
    reader.read("a", "binh");

    now = now.plus(Duration.ofMinutes(1));
    reader.read("a", "an");
    assertThat(sent).hasSize(4);
  }

  /** Mỗi người chỉ được một phần lượt trong ngày, để người khác còn lượt. */
  @Test
  void limitsEachCallerPerDay() {
    var reader = reader(100, 100);
    for (int i = 0; i < 4; i++) reader.read("a", "an");

    now = now.plus(Duration.ofMinutes(5));
    assertThatThrownBy(() -> reader.read("a", "an")).isInstanceOf(TooManyCallsException.class);
    reader.read("a", "binh");

    now = now.plus(Duration.ofDays(1));
    reader.read("a", "an");
    assertThat(sent).hasSize(6);
  }

  @Test
  void limitsTheWholeAppPerDay() {
    var reader = reader(100, 2);
    reader.read("a", "an");
    reader.read("a", "binh");

    now = now.plus(Duration.ofHours(16));
    assertThatThrownBy(() -> reader.read("a", "chi")).isInstanceOf(TooManyCallsException.class);

    now = now.plus(Duration.ofHours(1));
    reader.read("a", "chi");
    assertThat(sent).hasSize(3);
  }

  @Test
  void limitsTheWholeAppPerMinute() {
    var reader = reader(2, 100, 100, Duration.ofSeconds(14));
    reader.read("a", "an");
    reader.read("a", "binh");

    // Lúc này là giây thứ 10 của phút.
    assertThatThrownBy(() -> reader.read("a", "chi"))
        .isInstanceOfSatisfying(
            TooManyCallsException.class,
            e -> assertThat(e.toResponse().getHeaders().getFirst("Retry-After")).isEqualTo("50"));
  }

  @Test
  void asksAgainOnceWhenTheAiIsBusy() {
    var reader = reader(100, 100);
    failures.add(new AiBusyException("bận"));

    assertThat(reader.read("gọi 0912345678", "an")).isEqualTo(NOTHING);
    assertThat(sent).containsExactly("gọi [số điện thoại]", "gọi [số điện thoại]");

    failures.add(new AiBusyException("bận"));
    failures.add(new AiBusyException("vẫn bận"));
    assertThatThrownBy(() -> reader.read("a", "binh")).hasMessage("vẫn bận");
    assertThat(sent).hasSize(4);
  }

  @Test
  void doesNotAskAgainWhenThatCannotHelp() {
    failures.add(new AiUnavailableException("hết lượt miễn phí"));

    assertThatThrownBy(() -> reader(100, 100).read("a", "an")).hasMessage("hết lượt miễn phí");
    assertThat(sent).hasSize(1);
  }

  /** Người dùng không phải chờ quá tổng thời gian, nên lần hai chỉ được chờ phần còn lại. */
  @Test
  void theSecondCallOnlyGetsTheTimeThatIsLeft() {
    failures.add(new AiBusyException("bận"));
    reader(100, 100, 100, Duration.ofSeconds(5)).read("a", "an");

    assertThat(timeouts.getFirst()).isEqualTo(Duration.ofSeconds(8));
    assertThat(timeouts.getLast()).isBetween(Duration.ofSeconds(4), Duration.ofSeconds(5));

    failures.add(new AiBusyException("bận"));
    assertThatThrownBy(() -> reader(100, 100, 100, Duration.ZERO).read("a", "an"))
        .hasMessage("bận");
    assertThat(sent).hasSize(3);
  }

  /** Lượt gọi lại là lượt thật của Google. Hết lượt thì thôi, không gọi lại. */
  @Test
  void askingAgainUsesUpTheFreeCalls() {
    failures.add(new AiBusyException("bận"));
    var twoPerDay = reader(100, 2);
    twoPerDay.read("a", "an");
    assertThatThrownBy(() -> twoPerDay.read("a", "binh")).isInstanceOf(TooManyCallsException.class);

    failures.add(new AiBusyException("bận"));
    assertThatThrownBy(() -> reader(100, 1).read("a", "an")).hasMessage("bận");
    failures.add(new AiBusyException("bận"));
    assertThatThrownBy(() -> reader(1, 100, 100, Duration.ofSeconds(14)).read("a", "an"))
        .hasMessage("bận");
    assertThat(sent).hasSize(4);
  }

  /** Người dùng chỉ bấm một lần thì chỉ mất một lần hỏi trong phút đó. */
  @Test
  void askingAgainDoesNotCountAsAnotherQuestion() {
    var reader = reader(2, 100);
    failures.add(new AiBusyException("bận"));
    reader.read("a", "an");
    reader.read("a", "an");

    assertThatThrownBy(() -> reader.read("a", "an")).isInstanceOf(TooManyCallsException.class);
    assertThat(sent).hasSize(3);
  }

  @Test
  void withoutAiItIsOffInsteadOfBroken() {
    var reader =
        new SentenceReader(
            Optional.empty(),
            new AiCallLimiter(1, 1, 1, 1, Clock.systemUTC()),
            Duration.ofSeconds(1),
            Duration.ofSeconds(1),
            Duration.ZERO);

    assertThat(reader.isEnabled()).isFalse();
    assertThatThrownBy(() -> reader.read("a", "an")).isInstanceOf(AiUnavailableException.class);
  }
}
