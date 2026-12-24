package com.seatscape.order;

import com.seatscape.event.HoldRepository;
import com.seatscape.event.HoldRepository.Availability;
import com.seatscape.event.HoldRepository.NotOnSaleException;
import com.seatscape.order.DiscountRepository.DiscountCode;
import com.seatscape.order.OrderRepository.AppliedDiscount;
import com.seatscape.order.OrderRepository.OrderWithTickets;
import com.seatscape.order.OrderRepository.PlacedOrder;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Trả tiền cho các ghế đang giữ. Chưa nối với cổng thanh toán nào: người mua tự chọn lần này trả
 * tiền ra sao, để thử được cả lúc hỏng.
 */
@Service
class OrderService {

  private final HoldRepository holds;
  private final OrderRepository orders;
  private final DiscountService discounts;
  private final DiscountRepository codes;

  OrderService(
      HoldRepository holds,
      OrderRepository orders,
      DiscountService discounts,
      DiscountRepository codes) {
    this.holds = holds;
    this.orders = orders;
    this.discounts = discounts;
    this.codes = codes;
  }

  /** Kết quả thanh toán do người mua tự chọn. */
  enum SimulatedPayment {
    SUCCESS("PAID"),
    DECLINED("FAILED"),
    /** Loay hoay ở trang ngân hàng tới lúc hết giờ giữ ghế. */
    TIMED_OUT("EXPIRED");

    private final String orderStatus;

    SimulatedPayment(String orderStatus) {
      this.orderStatus = orderStatus;
    }
  }

  /**
   * @param seatIds các ghế người mua đang thấy trên màn hình, theo thứ tự tăng dần
   * @param total số tiền phải trả người mua đang thấy trên màn hình, đã trừ phần giảm
   * @param discountCode {@code null} nếu không dùng mã giảm giá
   */
  record Purchase(
      long sessionId,
      List<Long> seatIds,
      long total,
      String idempotencyKey,
      SimulatedPayment payment,
      String discountCode) {

    /** Mua không dùng mã giảm giá. */
    Purchase(
        long sessionId,
        List<Long> seatIds,
        long total,
        String idempotencyKey,
        SimulatedPayment payment) {
      this(sessionId, seatIds, total, idempotencyKey, payment, null);
    }
  }

  /** Các ghế này không còn được giữ, hoặc không khớp với những gì người mua đang thấy. */
  static class HoldChangedException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    HoldChangedException() {
      super("Các ghế này không còn được giữ cho bạn");
    }
  }

  /** Dùng lại mã của một đơn cho việc mua các ghế khác. */
  static class KeyReusedException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    KeyReusedException() {
      super("Mã này đã dùng cho một đơn khác");
    }
  }

  /**
   * Tạo đơn, và nếu trả tiền được thì bán ghế và xuất vé, tất cả trong một giao dịch. Gửi lại cùng
   * {@code idempotencyKey} thì nhận lại đúng đơn cũ.
   *
   * @return rỗng nếu không có suất này
   * @throws DiscountRefusedException nếu mã giảm giá không dùng được. Ghế vẫn được giữ.
   */
  @Transactional
  public Optional<OrderWithTickets> buy(long userId, Purchase purchase) {
    long sessionId = purchase.sessionId();
    // Khoá trước rồi mới tìm đơn cũ: hai yêu cầu giống hệt tới cùng lúc thì yêu cầu sau phải thấy
    // được đơn của yêu cầu trước.
    Optional<Availability> seats = holds.lockHold(sessionId, userId);
    if (seats.isEmpty()) return Optional.empty();

    Optional<PlacedOrder> placed = orders.findByKey(userId, purchase.idempotencyKey());
    if (placed.isPresent()) {
      if (!placed.get().isFor(sessionId, purchase.seatIds())) throw new KeyReusedException();
      return orders.findByIdAndUser(placed.get().id(), userId);
    }

    if (!seats.get().onSale()) throw new NotOnSaleException();
    var hold = seats.get().myHold();
    if (hold == null || !hold.seatIds().equals(purchase.seatIds())) {
      throw new HoldChangedException();
    }
    AppliedDiscount discount = null;
    if (purchase.discountCode() != null) {
      DiscountCode code = discounts.lockForPayment(userId, purchase.discountCode());
      discount = new AppliedDiscount(code.id(), code.discountOf(hold.total()));
    }
    long toPay = hold.total() - (discount == null ? 0 : discount.amount());
    if (toPay != purchase.total()) throw new HoldChangedException();

    String status = purchase.payment().orderStatus;
    long orderId =
        switch (purchase.payment()) {
          case SUCCESS -> {
            long id = orders.create(userId, purchase, discount, status);
            holds.sell(sessionId, userId, hold.seatIds(), id);
            orders.issueTickets(id);
            if (discount != null) codes.countUse(discount.codeId());
            yield id;
          }
          case TIMED_OUT -> {
            holds.releaseAll(sessionId, userId);
            yield orders.recordFailure(userId, purchase, discount, status);
          }
          // Ghế vẫn được giữ tới hết giờ, để thử trả tiền lại.
          case DECLINED -> orders.recordFailure(userId, purchase, discount, status);
        };
    return orders.findByIdAndUser(orderId, userId);
  }
}
