package com.seatscape.advisor;

import com.seatscape.limit.TooManyCallsException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Map;

/**
 * Giới hạn số lần gọi AI, để không vượt lượt miễn phí và để một người bấm liên tục không dùng hết
 * lượt của mọi người. Đếm trong bộ nhớ: khởi động lại backend là đếm lại từ đầu.
 */
class AiCallLimiter {

  /** Google tính ngày mới của hạn mức miễn phí theo giờ này. */
  private static final ZoneId QUOTA_ZONE = ZoneId.of("America/Los_Angeles");

  private final int totalPerMinute;
  private final int perMinute;
  private final int perPersonPerDay;
  private final int perDay;
  private final Clock clock;

  private final Map<String, Integer> asksThisMinute = new HashMap<>();
  private Instant minute = Instant.MIN;
  private int totalThisMinute;
  private final Map<String, Integer> callsThisDay = new HashMap<>();
  private LocalDate day = LocalDate.MIN;
  private int callsToday;

  AiCallLimiter(int totalPerMinute, int perMinute, int perPersonPerDay, int perDay, Clock clock) {
    this.totalPerMinute = totalPerMinute;
    this.perMinute = perMinute;
    this.perPersonPerDay = perPersonPerDay;
    this.perDay = perDay;
    this.clock = clock;
  }

  /**
   * Người này vừa hỏi một câu. Còn lượt thì tính luôn một lượt.
   *
   * @throws TooManyCallsException nếu hết lượt
   */
  synchronized void ask(String caller) {
    Instant now = clock.instant();
    startNewPeriods(now);
    if (isDayUsedUp(caller)) {
      Instant tomorrow = day.plusDays(1).atStartOfDay(QUOTA_ZONE).toInstant();
      throw new TooManyCallsException(Duration.between(now, tomorrow));
    }
    if (totalThisMinute >= totalPerMinute || asksThisMinute.getOrDefault(caller, 0) >= perMinute) {
      throw new TooManyCallsException(Duration.between(now, minute.plus(1, ChronoUnit.MINUTES)));
    }
    asksThisMinute.merge(caller, 1, Integer::sum);
    count(caller);
  }

  /**
   * Xin một lượt để gọi lại câu vừa hỏng. Với Google đây là một lượt gọi như mọi lượt khác. Nhưng
   * người dùng chỉ bấm một lần, nên không tính vào số lần hỏi mỗi phút của họ.
   */
  synchronized boolean tryAgain(String caller) {
    startNewPeriods(clock.instant());
    if (isDayUsedUp(caller) || totalThisMinute >= totalPerMinute) return false;
    count(caller);
    return true;
  }

  private void startNewPeriods(Instant now) {
    if (!now.truncatedTo(ChronoUnit.MINUTES).equals(minute)) {
      minute = now.truncatedTo(ChronoUnit.MINUTES);
      asksThisMinute.clear();
      totalThisMinute = 0;
    }
    if (!LocalDate.ofInstant(now, QUOTA_ZONE).equals(day)) {
      day = LocalDate.ofInstant(now, QUOTA_ZONE);
      callsThisDay.clear();
      callsToday = 0;
    }
  }

  private boolean isDayUsedUp(String caller) {
    return callsToday >= perDay || callsThisDay.getOrDefault(caller, 0) >= perPersonPerDay;
  }

  private void count(String caller) {
    totalThisMinute++;
    callsThisDay.merge(caller, 1, Integer::sum);
    callsToday++;
  }
}
