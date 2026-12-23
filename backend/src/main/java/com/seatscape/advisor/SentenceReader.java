package com.seatscape.advisor;

import com.seatscape.advisor.WishParser.AiUnavailableException;
import java.util.Optional;
import java.util.regex.Pattern;

/** Đứng giữa người dùng và AI: giới hạn số lần gọi và che bớt thông tin cá nhân trong câu. */
class SentenceReader {

  private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+");

  /** Số điện thoại Việt Nam, di động hay để bàn, có thể viết cách quãng. Không đụng tới số tiền. */
  private static final Pattern PHONE =
      Pattern.compile("(?<!\\d)\\(?(?:\\+?84|0)(?:[ .()-]{0,2}\\d){9,10}(?!\\d)");

  private final Optional<WishParser> parser;
  private final AiCallLimiter limiter;

  SentenceReader(Optional<WishParser> parser, AiCallLimiter limiter) {
    this.parser = parser;
    this.limiter = limiter;
  }

  static class TooManyCallsException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    TooManyCallsException() {
      super("Đã hỏi quá nhiều lần, hãy chờ một lát");
    }
  }

  boolean isEnabled() {
    return parser.isPresent();
  }

  /**
   * @param caller ai đang hỏi, chỉ dùng để đếm số lần
   */
  ParsedWishes read(String sentence, String caller) {
    WishParser ai = parser.orElseThrow(() -> new AiUnavailableException("AI đang tắt"));
    if (!limiter.tryCall(caller)) throw new TooManyCallsException();
    return ai.parse(withoutContacts(sentence));
  }

  static String withoutContacts(String sentence) {
    String noEmail = EMAIL.matcher(sentence).replaceAll("[email]");
    return PHONE.matcher(noEmail).replaceAll("[số điện thoại]");
  }
}
