package com.seatscape.advisor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.seatscape.advisor.SentenceReader.TooManyCallsException;
import com.seatscape.advisor.WishParser.AiUnavailableException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.InstantSource;
import java.time.ZoneOffset;
import java.util.ArrayList;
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

  private SentenceReader reader(int perMinute, int perDay) {
    Clock ticking = ((InstantSource) () -> now).withZone(ZoneOffset.UTC);
    WishParser parser =
        sentence -> {
          sent.add(sentence);
          return NOTHING;
        };
    return new SentenceReader(
        Optional.of(parser), new AiCallLimiter(perMinute, 4, perDay, ticking));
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
  void withoutAiItIsOffInsteadOfBroken() {
    var reader =
        new SentenceReader(Optional.empty(), new AiCallLimiter(1, 1, 1, Clock.systemUTC()));

    assertThat(reader.isEnabled()).isFalse();
    assertThatThrownBy(() -> reader.read("a", "an")).isInstanceOf(AiUnavailableException.class);
  }
}
