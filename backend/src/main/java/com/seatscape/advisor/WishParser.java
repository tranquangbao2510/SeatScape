package com.seatscape.advisor;

import java.time.Duration;

/**
 * Đổi một câu tiếng Việt thành bộ lọc. Đây là chỗ duy nhất dùng AI, và nó không biết gì về ghế, giá
 * hay người dùng. Đổi nhà cung cấp thì viết thêm một lớp như {@link GeminiWishParser}.
 */
interface WishParser {

  /**
   * @param timeout chờ tối đa bao lâu
   * @throws AiBusyException nếu AI đang quá tải hoặc quá chậm, gọi lại thì có thể được
   * @throws AiUnavailableException nếu AI hỏng hoặc trả lời không dùng được
   */
  ParsedWishes parse(String sentence, Duration timeout);

  class AiUnavailableException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    AiUnavailableException(String message) {
      super(message);
    }
  }

  class AiBusyException extends AiUnavailableException {

    private static final long serialVersionUID = 1L;

    AiBusyException(String message) {
      super(message);
    }
  }
}
