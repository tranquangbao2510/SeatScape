package com.seatscape.order;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.ErrorResponseException;

/**
 * Mã giảm giá không dùng được. API trả 422 kèm {@code discountProblem} để trang web nói rõ lý do.
 */
class DiscountRefusedException extends ErrorResponseException {

  private static final long serialVersionUID = 1L;

  enum Reason {
    /** Không có mã này. */
    UNKNOWN,
    /** Quản trị đã ngừng mã này. */
    STOPPED,
    EXPIRED,
    USED_UP,
    /** Chính người này đã dùng mã này cho một đơn khác. */
    ALREADY_USED
  }

  private final Reason reason;

  DiscountRefusedException(Reason reason) {
    super(HttpStatus.UNPROCESSABLE_CONTENT, problem(reason), null);
    this.reason = reason;
  }

  Reason reason() {
    return reason;
  }

  private static ProblemDetail problem(Reason reason) {
    ProblemDetail problem =
        ProblemDetail.forStatusAndDetail(
            HttpStatus.UNPROCESSABLE_CONTENT, "Không dùng được mã giảm giá này");
    problem.setProperty("discountProblem", reason);
    return problem;
  }
}
