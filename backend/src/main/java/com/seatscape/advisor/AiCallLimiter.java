package com.seatscape.advisor;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Map;

/**
 * Giới hạn số lần gọi AI, để một người bấm liên tục không dùng hết lượt của mọi người. Đếm trong bộ
 * nhớ: khởi động lại backend là đếm lại từ đầu.
 */
class AiCallLimiter {

  /** Google tính ngày mới của hạn mức miễn phí theo giờ này. */
  private static final ZoneId QUOTA_ZONE = ZoneId.of("America/Los_Angeles");

  private final int perMinute;
  private final int perPersonPerDay;
  private final int perDay;
  private final Clock clock;

  private final Map<String, Integer> callsThisMinute = new HashMap<>();
  private Instant minute = Instant.MIN;
  private final Map<String, Integer> callsThisDay = new HashMap<>();
  private LocalDate day = LocalDate.MIN;
  private int callsToday;

  AiCallLimiter(int perMinute, int perPersonPerDay, int perDay, Clock clock) {
    this.perMinute = perMinute;
    this.perPersonPerDay = perPersonPerDay;
    this.perDay = perDay;
    this.clock = clock;
  }

  /** Còn lượt thì tính luôn một lượt cho người này. */
  synchronized boolean tryCall(String caller) {
    Instant now = clock.instant();
    if (!now.truncatedTo(ChronoUnit.MINUTES).equals(minute)) {
      minute = now.truncatedTo(ChronoUnit.MINUTES);
      callsThisMinute.clear();
    }
    if (!LocalDate.ofInstant(now, QUOTA_ZONE).equals(day)) {
      day = LocalDate.ofInstant(now, QUOTA_ZONE);
      callsThisDay.clear();
      callsToday = 0;
    }
    if (callsThisMinute.getOrDefault(caller, 0) >= perMinute
        || callsThisDay.getOrDefault(caller, 0) >= perPersonPerDay
        || callsToday >= perDay) {
      return false;
    }
    callsThisMinute.merge(caller, 1, Integer::sum);
    callsThisDay.merge(caller, 1, Integer::sum);
    callsToday++;
    return true;
  }
}
