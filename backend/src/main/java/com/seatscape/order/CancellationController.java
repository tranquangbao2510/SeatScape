package com.seatscape.order;

import com.seatscape.account.LoggedInUser;
import com.seatscape.event.ProgrammeConflictException;
import com.seatscape.order.CancellationService.SessionRefund;
import com.seatscape.order.OrderRepository.OrderWithTickets;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Huỷ vé và huỷ suất. Hoàn tiền chỉ là mô phỏng, giống như lúc trả tiền. */
@RestController
class CancellationController {

  private final CancellationService service;

  CancellationController(CancellationService service) {
    this.service = service;
  }

  record TicketsToCancel(@NotEmpty Set<@NotNull Long> ticketIds) {}

  /**
   * @param reason khách đọc được
   */
  record SessionToCancel(
      @NotBlank @Size(max = 200) @Pattern(regexp = "\\P{Cntrl}*") String reason) {}

  /** Đơn của người khác cũng trả 404 như đơn không có. */
  @PostMapping("/api/orders/{id}/cancellations")
  ResponseEntity<OrderWithTickets> cancelTickets(
      @PathVariable long id,
      @Valid @RequestBody TicketsToCancel request,
      @AuthenticationPrincipal LoggedInUser user) {
    return ResponseEntity.of(service.cancelTickets(user.getId(), id, request.ticketIds()));
  }

  @PostMapping("/api/admin/sessions/{id}/cancellation")
  ResponseEntity<SessionRefund> cancelSession(
      @PathVariable long id,
      @Valid @RequestBody SessionToCancel request,
      @AuthenticationPrincipal LoggedInUser admin) {
    return ResponseEntity.of(service.cancelSession(admin.getId(), id, request.reason().strip()));
  }

  @ExceptionHandler
  ProblemDetail refused(CancellationRefusedException e) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
    problem.setProperty("reason", e.reason());
    return problem;
  }

  @ExceptionHandler
  ProblemDetail conflict(ProgrammeConflictException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
  }

  @ExceptionHandler
  ProblemDetail badRequest(IllegalArgumentException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage());
  }
}
