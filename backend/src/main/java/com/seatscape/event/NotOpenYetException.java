package com.seatscape.event;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.ErrorResponseException;

/**
 * Suất này chưa tới giờ mở bán. Trả 409 kèm {@code opensInMs}, khác với suất đã ngừng bán (410), vì
 * chờ thêm là mua được.
 */
public class NotOpenYetException extends ErrorResponseException {

  private static final long serialVersionUID = 1L;

  /**
   * @param opensInMs còn bao nhiêu mili giây nữa thì mở bán
   */
  NotOpenYetException(long opensInMs) {
    super(HttpStatus.CONFLICT, problem(opensInMs), null);
  }

  private static ProblemDetail problem(long opensInMs) {
    ProblemDetail problem =
        ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "Suất này chưa tới giờ mở bán");
    problem.setProperty("opensInMs", opensInMs);
    return problem;
  }
}
