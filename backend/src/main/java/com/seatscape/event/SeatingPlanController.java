package com.seatscape.event;

import com.seatscape.venue.PlanRejectedException;
import com.seatscape.venue.SeatingPlan;
import com.seatscape.venue.VenueLayouts;
import com.seatscape.venue.VenueLayouts.CurrentPlan;
import com.seatscape.venue.VenueLayouts.EditableVenue;
import com.seatscape.venue.VenueLayouts.Preview;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Ban tổ chức tự chỉnh số ghế, cách bố trí và giá từng khu của các sân cho phép làm vậy. */
@RestController
@RequestMapping("/api/admin/venues")
class SeatingPlanController {

  private final VenueLayouts layouts;
  private final SeatingPlanService plans;

  SeatingPlanController(VenueLayouts layouts, SeatingPlanService plans) {
    this.layouts = layouts;
    this.plans = plans;
  }

  record ChangeRequest(int revision, @NotNull SeatingPlan plan, boolean allowsMoving) {}

  @GetMapping
  List<EditableVenue> venues() {
    return layouts.findEditable();
  }

  @GetMapping("/{code}/plan")
  ResponseEntity<CurrentPlan> plan(@PathVariable String code) {
    return ResponseEntity.of(layouts.findPlan(code));
  }

  @PostMapping("/{code}/plan/preview")
  ResponseEntity<Preview> preview(@PathVariable String code, @RequestBody SeatingPlan plan) {
    return ResponseEntity.of(layouts.preview(code, plan));
  }

  @PutMapping("/{code}/plan")
  ResponseEntity<CurrentPlan> change(
      @PathVariable String code, @Valid @RequestBody ChangeRequest request) {
    return ResponseEntity.of(
        plans.change(code, request.revision(), request.plan(), request.allowsMoving()));
  }

  @ExceptionHandler
  ProblemDetail rejected(PlanRejectedException e) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
    problem.setProperty("reason", e.reason());
    return problem;
  }

  @ExceptionHandler
  ProblemDetail badRequest(IllegalArgumentException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, e.getMessage());
  }

  /** Cấu hình tự kiểm tra lúc được đọc từ JSON, nên câu giải thích nằm sâu trong lỗi đọc JSON. */
  @ExceptionHandler
  ProblemDetail unreadable(HttpMessageNotReadableException e) {
    for (Throwable cause = e; cause != null; cause = cause.getCause()) {
      if (cause instanceof IllegalArgumentException invalid) return badRequest(invalid);
    }
    return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "Dữ liệu gửi lên bị sai");
  }
}
