package com.seatscape.order;

import com.seatscape.event.HoldRepository;
import com.seatscape.limit.CallLimiter;
import com.seatscape.limit.TooManyCallsException;
import com.seatscape.order.DiscountRefusedException.Reason;
import com.seatscape.order.DiscountRepository.DiscountCode;
import com.seatscape.order.OrderService.HoldChangedException;
import java.time.InstantSource;
import java.util.Locale;
import java.util.Optional;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Mã giảm giá nhìn từ phía người mua: có dùng được không, và được giảm bao nhiêu. */
@Service
@EnableConfigurationProperties(DiscountSettings.class)
class DiscountService {

  private final DiscountRepository codes;
  private final HoldRepository holds;
  private final CallLimiter wrongCodes;

  DiscountService(DiscountRepository codes, HoldRepository holds, DiscountSettings settings) {
    this.codes = codes;
    this.holds = holds;
    this.wrongCodes = new CallLimiter(settings.wrongCodes(), InstantSource.system());
  }

  /**
   * @param total còn phải trả bao nhiêu, đồng Việt Nam
   */
  record Offer(String code, long discount, long total) {}

  /** Người mua gõ thường, hay dán dư khoảng trắng, đều được. */
  static String normalize(String typed) {
    return typed.strip().toUpperCase(Locale.ROOT);
  }

  /**
   * Tính thử cho các ghế người này đang giữ. Chưa giữ chỗ lượt nào: tới lúc trả tiền mới tính lượt,
   * nên mã có thể hết trước đó.
   *
   * @return rỗng nếu không có suất này
   * @throws HoldChangedException nếu không giữ ghế nào
   * @throws DiscountRefusedException nếu mã không dùng được
   * @throws TooManyCallsException nếu nhập sai quá nhiều lần
   */
  @Transactional(readOnly = true)
  public Optional<Offer> offer(long sessionId, long userId, String typed) {
    return holds
        .findAvailability(sessionId, userId)
        .map(seats -> {
          if (seats.myHold() == null) throw new HoldChangedException();
          long total = seats.myHold().total();
          DiscountCode code = check(userId, codes.find(normalize(typed)));
          long discount = code.discountOf(total);
          return new Offer(code.code(), discount, total - discount);
        });
  }

  /**
   * Lấy mã để trả tiền ngay trong giao dịch này. Mã bị khoá tới hết giao dịch, nên bao nhiêu người
   * cùng dùng một lúc cũng không vượt số lượt.
   *
   * @throws DiscountRefusedException nếu mã không dùng được
   * @throws TooManyCallsException nếu nhập sai quá nhiều lần
   */
  DiscountCode lockForPayment(long userId, String typed) {
    return check(userId, codes.lock(normalize(typed)));
  }

  private DiscountCode check(long userId, Optional<DiscountCode> found) {
    // Chỉ đếm lần nhập mã không có thật, để không ai dò ra mã bằng cách thử hàng loạt.
    String caller = "user " + userId;
    wrongCodes
        .tryCall(caller)
        .ifPresent(wait -> {
          throw new TooManyCallsException(wait);
        });
    DiscountCode code = found.orElseThrow(() -> new DiscountRefusedException(Reason.UNKNOWN));
    wrongCodes.giveBack(caller);

    if (code.isStopped()) throw new DiscountRefusedException(Reason.STOPPED);
    if (code.isExpired()) throw new DiscountRefusedException(Reason.EXPIRED);
    if (codes.isUsedBy(userId, code.id())) throw new DiscountRefusedException(Reason.ALREADY_USED);
    if (code.used() >= code.maxUses()) throw new DiscountRefusedException(Reason.USED_UP);
    return code;
  }
}
