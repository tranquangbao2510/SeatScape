package com.seatscape.stats;

import com.seatscape.stats.SalesStatsRepository.SalesStats;
import com.seatscape.stats.SalesStatsRepository.When;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class SalesStatsController {

  private final SalesStatsRepository stats;

  SalesStatsController(SalesStatsRepository stats) {
    this.stats = stats;
  }

  /**
   * Bỏ trống {@code eventId} là mọi sự kiện, bỏ trống {@code when} là cả suất sắp diễn lẫn đã diễn.
   */
  @GetMapping("/api/admin/stats")
  ResponseEntity<SalesStats> stats(
      @RequestParam(required = false) Long eventId, @RequestParam(required = false) When when) {
    return ResponseEntity.of(stats.find(eventId, when));
  }
}
