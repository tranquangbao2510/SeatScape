package com.seatscape.limit;

import java.time.Duration;
import java.time.Instant;
import java.time.InstantSource;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * Giới hạn số lần mỗi người được làm một việc. Giờ bắt đầu tính từ lần đầu tiên, hết giờ thì đếm
 * lại từ đầu. Đếm trong bộ nhớ: khởi động lại backend là đếm lại, và chạy hai backend thì mỗi bên
 * đếm riêng.
 */
public class CallLimiter {

  /**
   * @param calls được mấy lần
   * @param window trong bao lâu
   */
  public record Limit(int calls, Duration window) {}

  private record Window(Instant end, int calls) {}

  private final Limit limit;
  private final InstantSource clock;

  /** Ai bắt đầu trước đứng trước, nên những ai hết giờ luôn nằm ở đầu. */
  private final Map<String, Window> windows = new LinkedHashMap<>();

  public CallLimiter(Limit limit, InstantSource clock) {
    this.limit = limit;
    this.clock = clock;
  }

  /**
   * Còn lượt thì tính luôn một lượt.
   *
   * @return rỗng nếu được làm, còn không thì là thời gian phải chờ
   */
  public synchronized Optional<Duration> tryCall(String caller) {
    Instant now = clock.instant();
    forgetEnded(now);
    Window window = windows.get(caller);
    if (window == null) window = new Window(now.plus(limit.window()), 0);
    if (window.calls() >= limit.calls()) return Optional.of(Duration.between(now, window.end()));
    windows.put(caller, new Window(window.end(), window.calls() + 1));
    return Optional.empty();
  }

  /** Trả lại một lượt đã tính. */
  public synchronized void giveBack(String caller) {
    windows.computeIfPresent(
        caller,
        (key, window) -> window.calls() == 1 ? null : new Window(window.end(), window.calls() - 1));
  }

  /** Đếm lại từ đầu cho người này. */
  public synchronized void reset(String caller) {
    windows.remove(caller);
  }

  /** Đang nhớ bao nhiêu người. */
  synchronized int size() {
    return windows.size();
  }

  private void forgetEnded(Instant now) {
    Iterator<Window> oldestFirst = windows.values().iterator();
    while (oldestFirst.hasNext() && !oldestFirst.next().end().isAfter(now)) oldestFirst.remove();
  }
}
