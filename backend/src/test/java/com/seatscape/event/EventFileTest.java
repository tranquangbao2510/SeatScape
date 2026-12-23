package com.seatscape.event;

import static org.assertj.core.api.Assertions.assertThat;

import com.seatscape.event.EventFile.Price;
import com.seatscape.event.EventFile.Schedule;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalTime;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class EventFileTest {

  private static final List<Price> PRICES = List.of(new Price("MAIN", null, 1L));

  @Test
  void usesVietnamDatesAndSkipsWhatHasStarted() {
    var daily =
        new Schedule(
            "cinema-01", null, List.of(LocalTime.of(10, 0), LocalTime.of(19, 30)), 1, PRICES);

    // 17:30 giờ UTC ngày 23 đã là 0:30 ngày 24 ở Việt Nam.
    assertThat(daily.startsAfter(Instant.parse("2026-12-23T17:30:00Z")))
        .containsExactly(
            Instant.parse("2026-12-24T03:00:00Z"),
            Instant.parse("2026-12-24T12:30:00Z"),
            Instant.parse("2026-12-25T03:00:00Z"),
            Instant.parse("2026-12-25T12:30:00Z"));
    // Đúng giờ diễn là đã bắt đầu, không mở bán nữa.
    assertThat(daily.startsAfter(Instant.parse("2026-12-24T03:00:00Z"))).hasSize(3);
  }

  @Test
  void keepsOnlyTheChosenDays() {
    var weekly =
        new Schedule(
            "concert-01", Set.of(DayOfWeek.SATURDAY), List.of(LocalTime.of(20, 0)), 28, PRICES);

    assertThat(weekly.startsAfter(Instant.parse("2026-12-23T00:00:00Z")))
        .containsExactly(
            Instant.parse("2026-12-26T13:00:00Z"),
            Instant.parse("2027-01-02T13:00:00Z"),
            Instant.parse("2027-01-09T13:00:00Z"),
            Instant.parse("2027-01-16T13:00:00Z"));
  }
}
