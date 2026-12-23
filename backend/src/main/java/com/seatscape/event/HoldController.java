package com.seatscape.event;

import com.seatscape.account.LoggedInUser;
import com.seatscape.event.HoldRepository.Availability;
import com.seatscape.event.HoldRepository.NotOnSaleException;
import com.seatscape.event.HoldRepository.SeatsRestingException;
import com.seatscape.event.HoldRepository.SeatsTakenException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.Set;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Ghế nào còn trống, giữ ghế và bỏ giữ. Giữ hay bỏ giữ xong thì trả luôn tình trạng mới nhất. */
@RestController
class HoldController {

  private final HoldRepository holds;

  HoldController(HoldRepository holds) {
    this.holds = holds;
  }

  record HoldRequest(@NotNull Set<@NotNull Long> seatIds) {}

  /** Trang chọn ghế hỏi lại vài giây một lần, nên chỉ gửi các ghế không còn trống. */
  @GetMapping("/api/sessions/{id}/availability")
  ResponseEntity<Availability> availability(
      @PathVariable long id, @AuthenticationPrincipal LoggedInUser user) {
    return ResponseEntity.of(holds.findAvailability(id, user == null ? null : user.getId()));
  }

  @PostMapping("/api/sessions/{id}/holds")
  ResponseEntity<Availability> hold(
      @PathVariable long id,
      @Valid @RequestBody HoldRequest request,
      @AuthenticationPrincipal LoggedInUser user) {
    return ResponseEntity.of(holds.hold(id, user.getId(), request.seatIds()));
  }

  @DeleteMapping("/api/sessions/{id}/holds")
  ResponseEntity<Availability> release(
      @PathVariable long id, @AuthenticationPrincipal LoggedInUser user) {
    return ResponseEntity.of(holds.releaseAll(id, user.getId()));
  }

  @ExceptionHandler
  ProblemDetail seatsTaken(SeatsTakenException e) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
    problem.setProperty("seatIds", e.seatIds());
    return problem;
  }

  /** {@code Retry-After} là số giây phải chờ. */
  @ExceptionHandler
  ResponseEntity<ProblemDetail> seatsResting(SeatsRestingException e) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
    problem.setProperty("restingSeatIds", e.seatIds());
    return ResponseEntity.status(HttpStatus.CONFLICT)
        // Làm tròn lên, để chờ đúng chừng đó giây thì chắc chắn giữ được.
        .header(HttpHeaders.RETRY_AFTER, String.valueOf((e.waitTime().toMillis() + 999) / 1000))
        .body(problem);
  }

  @ExceptionHandler
  ProblemDetail notOnSale(NotOnSaleException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.GONE, e.getMessage());
  }

  @ExceptionHandler
  ProblemDetail badRequest(IllegalArgumentException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage());
  }
}
