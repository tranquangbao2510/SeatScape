package com.seatscape.order;

import com.seatscape.event.HoldRepository;
import com.seatscape.event.ProgrammeConflictException;
import com.seatscape.event.ProgrammeRepository;
import com.seatscape.order.CancellationRefusedException.Reason;
import com.seatscape.order.CancellationRepository.LockedTicket;
import com.seatscape.order.CancellationRepository.Refund;
import com.seatscape.order.OrderRepository.OrderWithTickets;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Huỷ vé và hoàn tiền mô phỏng. Khoá theo cùng thứ tự với lúc mua: người dùng, ghế, rồi mã giảm
 * giá. Vé nằm giữa ghế và mã, vì cửa soát vé chỉ khoá đúng một vé.
 */
@Service
class CancellationService {

  private final HoldRepository holds;
  private final ProgrammeRepository programme;
  private final OrderRepository orders;
  private final CancellationRepository cancellations;
  private final DiscountRepository codes;

  CancellationService(
      HoldRepository holds,
      ProgrammeRepository programme,
      OrderRepository orders,
      CancellationRepository cancellations,
      DiscountRepository codes) {
    this.holds = holds;
    this.programme = programme;
    this.orders = orders;
    this.cancellations = cancellations;
    this.codes = codes;
  }

  /**
   * @param tickets số vé vừa huỷ
   * @param refunded tổng tiền hoàn, đồng Việt Nam
   */
  record SessionRefund(int orders, int tickets, long refunded) {}

  /**
   * Người mua tự huỷ vài vé hoặc cả đơn, được hết hoặc không vé nào. Vé đã huỷ từ trước thì bỏ qua,
   * nên bấm hai lần hay gửi lại cũng chỉ hoàn tiền một lần.
   *
   * @return rỗng nếu người này không có đơn đó
   * @throws CancellationRefusedException nếu có vé không huỷ được nữa
   * @throws IllegalArgumentException nếu có vé không thuộc đơn này
   */
  @Transactional
  public Optional<OrderWithTickets> cancelTickets(long userId, long orderId, Set<Long> ticketIds) {
    if (orders.findByIdAndUser(orderId, userId).isEmpty()) return Optional.empty();
    holds.lockSold(orderId, userId);
    List<LockedTicket> chosen =
        cancellations.lockTickets(orderId).stream()
            .filter(ticket -> ticketIds.contains(ticket.id()))
            .toList();
    if (chosen.size() < ticketIds.size()) {
      throw new IllegalArgumentException("Có vé không thuộc đơn này");
    }
    List<LockedTicket> valid = chosen.stream().filter(LockedTicket::isValid).toList();
    if (!valid.isEmpty()) {
      if (valid.stream().anyMatch(LockedTicket::isUsed)) {
        throw new CancellationRefusedException(Reason.USED);
      }
      if (!orders.findCancelWindow(orderId).isOpen()) {
        throw new CancellationRefusedException(Reason.TOO_LATE);
      }
      cancellations.cancelTickets(valid.stream().map(LockedTicket::id).toList(), userId);
      holds.takeBack(orderId, valid.stream().map(LockedTicket::seatId).toList());
      codes.giveBackUses(cancellations.closeEmptyOrders(List.of(orderId)));
    }
    return orders.findByIdAndUser(orderId, userId);
  }

  /**
   * Huỷ cả suất: ngừng bán, bỏ mọi lượt giữ ghế, huỷ và hoàn tiền mọi vé.
   *
   * @param reason khách đọc được
   * @return rỗng nếu không có suất này
   * @throws ProgrammeConflictException nếu suất đã diễn hoặc đã huỷ
   */
  @Transactional
  public Optional<SessionRefund> cancelSession(long adminId, long sessionId, String reason) {
    if (!programme.cancelSession(sessionId, reason, adminId)) return Optional.empty();
    List<Refund> refunds = cancellations.cancelAllTickets(sessionId, adminId);
    List<Long> orderIds = refunds.stream().map(Refund::orderId).distinct().toList();
    codes.giveBackUses(cancellations.closeEmptyOrders(orderIds));
    return Optional.of(
        new SessionRefund(
            orderIds.size(), refunds.size(), refunds.stream().mapToLong(Refund::refund).sum()));
  }
}
