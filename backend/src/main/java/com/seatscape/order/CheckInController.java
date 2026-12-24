package com.seatscape.order;

import com.seatscape.order.CheckInRepository.Attendance;
import com.seatscape.order.CheckInService.CheckIn;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Soát vé ở cửa vào của một suất. */
@RestController
@RequestMapping("/api/admin/sessions/{id}/check-ins")
class CheckInController {

  private final CheckInRepository tickets;
  private final CheckInService service;

  CheckInController(CheckInRepository tickets, CheckInService service) {
    this.tickets = tickets;
    this.service = service;
  }

  /**
   * @param code nội dung mã QR vừa quét. Có thể là mã của bất cứ thứ gì, không chỉ là vé.
   */
  record ScannedCode(@NotNull String code) {}

  @GetMapping
  ResponseEntity<Attendance> attendance(@PathVariable long id) {
    return ResponseEntity.of(tickets.findAttendance(id));
  }

  /** Không cho vào cũng trả 200: vé đã được kiểm tra xong, kết quả nằm ở {@code result}. */
  @PostMapping
  ResponseEntity<CheckIn> checkIn(@PathVariable long id, @Valid @RequestBody ScannedCode scanned) {
    return ResponseEntity.of(service.checkIn(id, scanned.code()));
  }
}
