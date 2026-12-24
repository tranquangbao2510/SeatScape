package com.seatscape.order;

import com.seatscape.order.CheckInRepository.Attendance;
import com.seatscape.order.CheckInRepository.ScannedTicket;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Kiểm tra một mã QR ở cửa, và nếu vé dùng được thì ghi là đã dùng. */
@Service
class CheckInService {

  private final CheckInRepository tickets;

  CheckInService(CheckInRepository tickets) {
    this.tickets = tickets;
  }

  enum Result {
    /** Cho vào. Đây là kết quả duy nhất có ghi vào database. */
    ADMITTED,
    ALREADY_USED,
    /** Vé thật nhưng của suất khác. */
    WRONG_SESSION,
    /** Vé hoặc cả suất đã bị huỷ. */
    CANCELLED,
    /** Không có vé nào mang mã này. */
    UNKNOWN
  }

  /**
   * @param ticket {@code null} nếu không có vé nào mang mã này
   */
  record CheckIn(Result result, ScannedTicket ticket, Attendance attendance) {}

  /**
   * @param staffId người đang soát vé
   * @return rỗng nếu không có suất này
   */
  @Transactional
  public Optional<CheckIn> checkIn(long sessionId, String code, long staffId) {
    Optional<UUID> token = parse(code);
    // Ghi trước rồi mới xem vé. Xem trước rồi mới ghi thì hai cửa quét cùng lúc đều thấy là chưa
    // dùng.
    boolean isAdmitted = token.isPresent() && tickets.markUsed(sessionId, token.get(), staffId);
    ScannedTicket ticket = token.flatMap(tickets::findByToken).orElse(null);
    Result result = isAdmitted ? Result.ADMITTED : whyRefused(sessionId, ticket);
    return tickets
        .findAttendance(sessionId)
        .map(attendance -> new CheckIn(result, ticket, attendance));
  }

  private static Result whyRefused(long sessionId, ScannedTicket ticket) {
    if (ticket == null) return Result.UNKNOWN;
    if (ticket.cancelledAt() != null) return Result.CANCELLED;
    if (ticket.sessionId() != sessionId) return Result.WRONG_SESSION;
    return Result.ALREADY_USED;
  }

  private static Optional<UUID> parse(String code) {
    try {
      return Optional.of(UUID.fromString(code.strip()));
    } catch (IllegalArgumentException e) {
      return Optional.empty();
    }
  }
}
