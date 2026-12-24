package com.seatscape.order;

import com.seatscape.account.LoggedInUser;
import com.seatscape.limit.TooManyCallsException;
import com.seatscape.order.DiscountRepository.DiscountCode;
import com.seatscape.order.DiscountRepository.Kind;
import com.seatscape.order.DiscountService.Offer;
import com.seatscape.order.OrderService.HoldChangedException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Mã giảm giá: người mua thử mã, quản trị tạo và ngừng mã. */
@RestController
class DiscountController {

  private static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");

  private final DiscountRepository codes;
  private final DiscountService service;

  DiscountController(DiscountRepository codes, DiscountService service) {
    this.codes = codes;
    this.service = service;
  }

  record TypedCode(@NotNull @Size(max = 100) @Pattern(regexp = "\\P{Cntrl}*") String code) {}

  /**
   * @param value số phần trăm hoặc số đồng, tuỳ {@code kind}
   * @param lastDay dùng được tới hết ngày này, theo giờ Việt Nam
   */
  record NewCode(
      @NotNull @Pattern(regexp = "\\s*[A-Za-z0-9]{3,20}\\s*") String code,
      @NotNull Kind kind,
      @Min(1) @Max(100_000_000) long value,
      @NotNull LocalDate lastDay,
      @Min(1) @Max(1_000_000) int maxUses) {

    @AssertTrue
    boolean isAtMostAllOfThePrice() {
      return kind != Kind.PERCENT || value <= 100;
    }

    @AssertTrue
    boolean isStillUsable() {
      return lastDay == null || !lastDay.isBefore(LocalDate.now(VIETNAM));
    }
  }

  record StopSettings(@NotNull Boolean isStopped) {}

  /** Thử mã trên các ghế đang giữ. Là POST để mã không nằm trong địa chỉ, khỏi bị ghi vào log. */
  @PostMapping("/api/sessions/{id}/discount")
  ResponseEntity<Offer> offer(
      @PathVariable long id,
      @Valid @RequestBody TypedCode typed,
      @AuthenticationPrincipal LoggedInUser user) {
    return ResponseEntity.of(service.offer(id, user.getId(), typed.code()));
  }

  @GetMapping("/api/admin/discounts")
  List<DiscountCode> all() {
    return codes.findAll();
  }

  /** Trả về danh sách mới, để trang khỏi phải hỏi thêm lần nữa. */
  @PostMapping("/api/admin/discounts")
  List<DiscountCode> create(@Valid @RequestBody NewCode code) {
    boolean isCreated =
        codes.create(
            DiscountService.normalize(code.code()),
            code.kind(),
            code.value(),
            code.lastDay(),
            code.maxUses());
    if (!isCreated) throw new ResponseStatusException(HttpStatus.CONFLICT, "Đã có mã này");
    return codes.findAll();
  }

  @PutMapping("/api/admin/discounts/{id}/stopped")
  List<DiscountCode> setStopped(@PathVariable long id, @Valid @RequestBody StopSettings settings) {
    if (!codes.setStopped(id, settings.isStopped())) {
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không có mã này");
    }
    return codes.findAll();
  }

  @ExceptionHandler
  ProblemDetail holdChanged(HoldChangedException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
  }

  @ExceptionHandler
  ResponseEntity<ProblemDetail> tooManyCalls(TooManyCallsException e) {
    return e.toResponse();
  }
}
