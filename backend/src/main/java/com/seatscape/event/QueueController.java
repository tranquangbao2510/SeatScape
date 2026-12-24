package com.seatscape.event;

import com.seatscape.account.LoggedInUser;
import com.seatscape.event.QueueRepository.AdminQueue;
import com.seatscape.event.QueueRepository.Turn;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Hàng chờ lúc mở bán. Phải đăng nhập mới xếp hàng được, vì mỗi người chỉ có một chỗ. */
@RestController
class QueueController {

  private final QueueRepository queues;

  QueueController(QueueRepository queues) {
    this.queues = queues;
  }

  /**
   * @param maxInside cho bao nhiêu người chọn ghế cùng lúc, {@code null} là tắt hàng chờ
   */
  record QueueSettings(@Min(1) @Max(10_000) Integer maxInside) {}

  /** Trang chờ gọi lại vài giây một lần. */
  @PostMapping("/api/sessions/{id}/queue")
  ResponseEntity<Turn> join(@PathVariable long id, @AuthenticationPrincipal LoggedInUser user) {
    return ResponseEntity.of(queues.join(id, user.getId()));
  }

  @GetMapping("/api/admin/queues")
  List<AdminQueue> all() {
    return queues.findForAdmin();
  }

  @PutMapping("/api/admin/sessions/{id}/queue")
  ResponseEntity<Void> change(@PathVariable long id, @Valid @RequestBody QueueSettings settings) {
    return queues.setMaxInside(id, settings.maxInside())
        ? ResponseEntity.noContent().build()
        : ResponseEntity.notFound().build();
  }
}
