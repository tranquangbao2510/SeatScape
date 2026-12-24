package com.seatscape.event;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.ErrorResponseException;

/**
 * Suất này đang có hàng chờ và chưa tới lượt người này. Mọi API đều trả 403 kèm {@code mustQueue},
 * để trang web phân biệt được với lỗi không có quyền.
 */
public class MustQueueException extends ErrorResponseException {

  private static final long serialVersionUID = 1L;

  MustQueueException() {
    super(HttpStatus.FORBIDDEN, problem(), null);
  }

  private static ProblemDetail problem() {
    ProblemDetail problem =
        ProblemDetail.forStatusAndDetail(HttpStatus.FORBIDDEN, "Chưa tới lượt bạn chọn ghế");
    problem.setProperty("mustQueue", true);
    return problem;
  }
}
