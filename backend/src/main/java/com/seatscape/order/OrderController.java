package com.seatscape.order;

import com.seatscape.account.LoggedInUser;
import com.seatscape.event.HoldRepository.NotOnSaleException;
import com.seatscape.limit.TooManyCallsException;
import com.seatscape.order.OrderRepository.Order;
import com.seatscape.order.OrderRepository.OrderWithTickets;
import com.seatscape.order.OrderService.HoldChangedException;
import com.seatscape.order.OrderService.KeyReusedException;
import com.seatscape.order.OrderService.Purchase;
import com.seatscape.order.OrderService.SimulatedPayment;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class OrderController {

  private final OrderRepository orders;
  private final OrderService service;

  OrderController(OrderRepository orders, OrderService service) {
    this.orders = orders;
    this.service = service;
  }

  /**
   * @param total số tiền phải trả, đã trừ phần giảm
   * @param discountCode {@code null} nếu không dùng mã giảm giá
   */
  record PurchaseRequest(
      @NotNull Long sessionId,
      @NotEmpty Set<@NotNull Long> seatIds,
      @NotNull Long total,
      @NotNull @Pattern(regexp = "[!-~]{1,64}") String idempotencyKey,
      @NotNull SimulatedPayment simulatedPayment,
      @Size(max = 100) @Pattern(regexp = "\\P{Cntrl}*") String discountCode) {

    Purchase toPurchase() {
      return new Purchase(
          sessionId,
          seatIds.stream().sorted().toList(),
          total,
          idempotencyKey,
          simulatedPayment,
          discountCode);
    }
  }

  /**
   * Thanh toán mô phỏng. Bị từ chối hay quá hạn cũng trả 200 kèm đơn: yêu cầu đã được xử lý xong,
   * kết quả nằm ở {@code status} của đơn.
   */
  @PostMapping("/api/orders")
  ResponseEntity<OrderWithTickets> buy(
      @Valid @RequestBody PurchaseRequest request, @AuthenticationPrincipal LoggedInUser user) {
    return ResponseEntity.of(service.buy(user.getId(), request.toPurchase()));
  }

  @GetMapping("/api/orders/me")
  List<Order> mine(@AuthenticationPrincipal LoggedInUser user) {
    return orders.findByUser(user.getId());
  }

  /** Đơn của người khác cũng trả 404 như đơn không có, để không lộ là đơn đó tồn tại. */
  @GetMapping("/api/orders/{id}")
  ResponseEntity<OrderWithTickets> one(
      @PathVariable long id, @AuthenticationPrincipal LoggedInUser user) {
    return ResponseEntity.of(orders.findByIdAndUser(id, user.getId()));
  }

  @GetMapping("/api/admin/orders")
  List<Order> all() {
    return orders.findNewestForAdmin();
  }

  @ExceptionHandler
  ProblemDetail holdChanged(HoldChangedException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
  }

  @ExceptionHandler
  ProblemDetail notOnSale(NotOnSaleException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.GONE, e.getMessage());
  }

  @ExceptionHandler
  ResponseEntity<ProblemDetail> tooManyCalls(TooManyCallsException e) {
    return e.toResponse();
  }

  @ExceptionHandler
  ProblemDetail keyReused(KeyReusedException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_CONTENT, e.getMessage());
  }
}
