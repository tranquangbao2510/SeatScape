package com.seatscape.limit;

import java.time.Duration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

/** Làm quá nhiều lần, phải chờ. */
public class TooManyCallsException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  private final Duration wait;

  public TooManyCallsException(Duration wait) {
    super("Quá nhiều lần, hãy chờ rồi thử lại");
    this.wait = wait;
  }

  /** Lỗi 429, kèm số giây phải chờ trong {@code Retry-After}. */
  public ResponseEntity<ProblemDetail> toResponse() {
    // Làm tròn lên, để chờ đúng chừng đó giây thì chắc chắn được.
    long seconds = wait.plusSeconds(1).minusNanos(1).toSeconds();
    return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
        .header(HttpHeaders.RETRY_AFTER, String.valueOf(seconds))
        .body(ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS, getMessage()));
  }
}
