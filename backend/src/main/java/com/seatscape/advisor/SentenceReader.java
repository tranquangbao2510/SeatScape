package com.seatscape.advisor;

import com.seatscape.advisor.WishParser.AiBusyException;
import com.seatscape.advisor.WishParser.AiUnavailableException;
import com.seatscape.limit.TooManyCallsException;
import java.time.Duration;
import java.util.Optional;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Đứng giữa người dùng và AI: giới hạn số lần gọi, che bớt thông tin cá nhân trong câu, và gọi lại
 * một lần khi AI bận.
 */
class SentenceReader {

  private static final Logger log = LoggerFactory.getLogger(SentenceReader.class);

  private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+");

  /** Số điện thoại Việt Nam, di động hay để bàn, có thể viết cách quãng. Không đụng tới số tiền. */
  private static final Pattern PHONE =
      Pattern.compile("(?<!\\d)\\(?(?:\\+?84|0)(?:[ .()-]{0,2}\\d){9,10}(?!\\d)");

  private final Optional<WishParser> parser;
  private final AiCallLimiter limiter;
  private final Duration timeout;
  private final Duration totalTimeout;
  private final Duration retryPause;

  /**
   * @param timeout một lần gọi chờ tối đa bao lâu
   * @param totalTimeout chờ tối đa bao lâu, tính cả lần gọi lại
   */
  SentenceReader(
      Optional<WishParser> parser,
      AiCallLimiter limiter,
      Duration timeout,
      Duration totalTimeout,
      Duration retryPause) {
    this.parser = parser;
    this.limiter = limiter;
    this.timeout = timeout;
    this.totalTimeout = totalTimeout;
    this.retryPause = retryPause;
  }

  boolean isEnabled() {
    return parser.isPresent();
  }

  /**
   * @param caller ai đang hỏi, chỉ dùng để đếm số lần
   * @throws TooManyCallsException nếu hết lượt hỏi
   */
  ParsedWishes read(String sentence, String caller) {
    WishParser ai = parser.orElseThrow(() -> new AiUnavailableException("AI đang tắt"));
    limiter.ask(caller);
    String safe = withoutContacts(sentence);
    long start = System.nanoTime();
    try {
      return ai.parse(safe, timeout);
    } catch (AiBusyException e) {
      Duration used = Duration.ofNanos(System.nanoTime() - start);
      Duration left = totalTimeout.minus(used).minus(retryPause);
      if (!left.isPositive()) throw e;
      pause(e);
      // Chờ xong mới xin lượt, để lượt này tính vào đúng phút mà nó được gọi.
      if (!limiter.tryAgain(caller)) throw e;
      log.info("Gọi AI lần hai vì: {}", e.getMessage());
      return ai.parse(safe, left.compareTo(timeout) < 0 ? left : timeout);
    }
  }

  private void pause(AiBusyException reason) {
    try {
      Thread.sleep(retryPause);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw reason;
    }
  }

  static String withoutContacts(String sentence) {
    String noEmail = EMAIL.matcher(sentence).replaceAll("[email]");
    return PHONE.matcher(noEmail).replaceAll("[số điện thoại]");
  }
}
