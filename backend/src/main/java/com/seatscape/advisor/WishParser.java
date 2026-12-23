package com.seatscape.advisor;

/**
 * Đổi một câu tiếng Việt thành bộ lọc. Đây là chỗ duy nhất dùng AI, và nó không biết gì về ghế, giá
 * hay người dùng. Đổi nhà cung cấp thì viết thêm một lớp như {@link GeminiWishParser}.
 */
interface WishParser {

  /**
   * @throws AiUnavailableException nếu AI hỏng, quá chậm hoặc trả lời không dùng được
   */
  ParsedWishes parse(String sentence);

  class AiUnavailableException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    AiUnavailableException(String message) {
      super(message);
    }
  }
}
