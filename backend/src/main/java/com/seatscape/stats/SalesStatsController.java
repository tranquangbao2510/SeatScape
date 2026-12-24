package com.seatscape.stats;

import com.seatscape.stats.SalesStatsRepository.SalesStats;
import com.seatscape.stats.SalesStatsRepository.When;
import java.io.IOException;
import java.time.LocalDateTime;
import java.util.Optional;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class SalesStatsController {

  private static final MediaType XLSX =
      MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");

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

  /** Đúng các con số của {@link #stats}, thành file Excel. */
  @GetMapping("/api/admin/stats/export")
  ResponseEntity<byte[]> export(
      @RequestParam(required = false) Long eventId, @RequestParam(required = false) When when)
      throws IOException {
    Optional<SalesStats> found = stats.find(eventId, when);
    if (found.isEmpty()) return ResponseEntity.notFound().build();
    var now = LocalDateTime.now(SalesWorkbook.VIETNAM);
    return ResponseEntity.ok()
        .contentType(XLSX)
        .header(
            HttpHeaders.CONTENT_DISPOSITION,
            "attachment; filename=\"seatscape-thong-ke-%s.xlsx\"".formatted(now.toLocalDate()))
        .body(SalesWorkbook.write(found.get(), eventId, when, now));
  }
}
