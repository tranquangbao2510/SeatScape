package com.seatscape.event;

/**
 * Dữ liệu gửi lên thì đúng, nhưng không hợp với các suất đang có. Câu giải thích hiện cho quản trị.
 */
class ProgrammeConflictException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  ProgrammeConflictException(String message) {
    super(message);
  }
}
