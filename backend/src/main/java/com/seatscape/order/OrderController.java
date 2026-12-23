package com.seatscape.order;

import com.seatscape.account.LoggedInUser;
import com.seatscape.order.OrderRepository.Order;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
class OrderController {

  private final OrderRepository orders;

  OrderController(OrderRepository orders) {
    this.orders = orders;
  }

  @GetMapping("/api/orders/me")
  List<Order> mine(@AuthenticationPrincipal LoggedInUser user) {
    return orders.findByUser(user.getId());
  }

  /** Đơn của người khác cũng trả 404 như đơn không có, để không lộ là đơn đó tồn tại. */
  @GetMapping("/api/orders/{id}")
  ResponseEntity<Order> one(@PathVariable long id, @AuthenticationPrincipal LoggedInUser user) {
    return ResponseEntity.of(orders.findByIdAndUser(id, user.getId()));
  }

  @GetMapping("/api/admin/orders")
  List<Order> all() {
    return orders.findNewestForAdmin();
  }
}
