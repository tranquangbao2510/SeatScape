package com.seatscape.order;

import com.seatscape.account.LoggedInUser;
import com.seatscape.order.TicketReturnRepository.DoorLog;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * Trả vé quét nhầm về chưa dùng. Chỉ quản trị gọi được: nhân viên mà tự trả được thì quét một vé,
 * trả lại, rồi cho người khác vào bằng chính vé đó.
 */
@RestController
@RequestMapping("/api/admin/sessions/{id}/returns")
class TicketReturnController {

  private final TicketReturnRepository returns;

  TicketReturnController(TicketReturnRepository returns) {
    this.returns = returns;
  }

  /**
   * @param usedAt đúng như backend đã trả về. Trong lúc quản trị đang xem mà vé đã được trả rồi
   *     quét lại, thì lần vào mới đó không bị xoá nhầm.
   */
  record MistakenScan(
      @NotNull Long ticketId,
      @NotNull Instant usedAt,
      @NotBlank @Size(max = 200) @Pattern(regexp = "\\P{Cntrl}*") String reason) {}

  @GetMapping
  ResponseEntity<DoorLog> log(@PathVariable long id) {
    return ResponseEntity.of(returns.findLog(id));
  }

  /** Trả về danh sách mới, để trang khỏi phải hỏi thêm lần nữa. */
  @PostMapping
  ResponseEntity<DoorLog> giveBack(
      @PathVariable long id,
      @Valid @RequestBody MistakenScan scan,
      @AuthenticationPrincipal LoggedInUser admin) {
    boolean isReturned =
        returns.giveBack(id, scan.ticketId(), scan.usedAt(), scan.reason().strip(), admin.getId());
    var log = returns.findLog(id);
    if (!isReturned && log.isPresent()) {
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Vé này không còn ở lần quét đó");
    }
    return ResponseEntity.of(log);
  }
}
