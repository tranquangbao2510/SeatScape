package com.seatscape.event;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Set;

/** Một file {@code resources/events/*.json}. */
record EventFile(
    String title,
    EventType type,
    String description,
    int durationMinutes,
    List<Schedule> schedules) {

  static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");

  EventFile {
    requireText(title, "title");
    requireText(description, "description");
    if (type == null) throw new IllegalArgumentException("thiếu type");
    if (durationMinutes < 1) throw new IllegalArgumentException("durationMinutes phải từ 1");
    schedules = requireItems(schedules, "schedules");
  }

  /**
   * Lịch lặp lại. Ghi theo thứ và giờ thay vì ngày cố định để lúc nào mở app cũng có suất sắp diễn.
   *
   * @param days những thứ có suất, bỏ trống là ngày nào cũng có
   * @param times giờ Việt Nam
   * @param daysAhead mở bán trước tới bao nhiêu ngày
   * @param prices bỏ trống nếu diễn ở sân mà ban tổ chức tự chỉnh, vì khi đó giá đi theo sơ đồ
   */
  record Schedule(
      String venue, Set<DayOfWeek> days, List<LocalTime> times, int daysAhead, List<Price> prices) {

    Schedule {
      requireText(venue, "venue");
      days = days == null || days.isEmpty() ? Set.of(DayOfWeek.values()) : Set.copyOf(days);
      times = requireItems(times, "times");
      if (daysAhead < 1 || daysAhead > 90) {
        throw new IllegalArgumentException("daysAhead phải từ 1 đến 90");
      }
      prices = prices == null ? List.of() : List.copyOf(prices);
    }

    /** Các suất chưa bắt đầu, từ hôm nay tới hết {@code daysAhead} ngày nữa. */
    List<Instant> startsAfter(Instant now) {
      LocalDate today = now.atZone(VIETNAM).toLocalDate();
      return today
          .datesUntil(today.plusDays(daysAhead + 1L))
          .filter(date -> days.contains(date.getDayOfWeek()))
          .flatMap(date -> times.stream().map(time -> ZonedDateTime.of(date, time, VIETNAM)))
          .map(ZonedDateTime::toInstant)
          .filter(start -> start.isAfter(now))
          .toList();
    }
  }

  /**
   * @param rows bỏ trống là giá chung của cả khu. Giá ghi riêng cho hàng thì thắng giá chung
   * @param price đồng Việt Nam
   */
  record Price(String section, List<String> rows, Long price) {

    Price {
      requireText(section, "section");
      rows = rows == null ? List.of() : List.copyOf(rows);
      if (price == null || price < 0) {
        throw new IllegalArgumentException("price phải là số từ 0 trở lên");
      }
    }
  }

  private static void requireText(String value, String name) {
    if (value == null || value.isBlank()) throw new IllegalArgumentException("thiếu " + name);
  }

  private static <T> List<T> requireItems(List<T> values, String name) {
    if (values == null || values.isEmpty()) throw new IllegalArgumentException("thiếu " + name);
    return List.copyOf(values);
  }
}
