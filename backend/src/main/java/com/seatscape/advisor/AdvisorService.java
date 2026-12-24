package com.seatscape.advisor;

import com.seatscape.event.HoldRepository;
import com.seatscape.event.HoldRepository.Availability;
import com.seatscape.event.HoldRepository.NotOnSaleException;
import java.util.HashSet;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;

@Service
class AdvisorService {

  private final AdvisorRepository seats;
  private final HoldRepository holds;

  AdvisorService(AdvisorRepository seats, HoldRepository holds) {
    this.seats = seats;
    this.holds = holds;
  }

  /**
   * Gợi ý ghế theo tình trạng ngay lúc hỏi. Ghế chính người này đang giữ thì vẫn gợi ý được, ghế họ
   * vừa giữ hết giờ thì không, vì chưa giữ lại được ngay. Lời gợi ý không giữ ghế giùm ai: lúc bấm
   * giữ mới biết chắc là còn. Vì vậy không cần giao dịch, và lúc tính toán thì không chiếm kết nối
   * database.
   *
   * @param userId {@code null} nếu chưa đăng nhập
   * @return rỗng nếu không có suất này
   */
  Optional<SeatAdvice> advise(long sessionId, Long userId, SeatWishes wishes) {
    return holds
        .findAvailability(sessionId, userId)
        .map(availability -> {
          // Chưa mở bán vẫn tư vấn, để người mua chọn sẵn ghế rồi tới giờ chỉ việc giữ.
          if (availability.hasEnded()) throw new NotOnSaleException();
          check(wishes, availability);
          Set<Long> unavailable = new HashSet<>(availability.held());
          unavailable.addAll(availability.sold());
          if (userId != null) unavailable.addAll(holds.findResting(sessionId, userId));
          return SeatAdvisor.advise(seats.findSeats(sessionId), unavailable, wishes);
        });
  }

  private static void check(SeatWishes wishes, Availability availability) {
    if (wishes.partySize() > availability.maxSeats()) {
      throw new IllegalArgumentException(
          "Mỗi lần chỉ chọn được tối đa %d ghế".formatted(availability.maxSeats()));
    }
    if (wishes.budget() != null
        && (wishes.budgetScope() == null || wishes.budgetScope() == BudgetScope.UNKNOWN)) {
      throw new IllegalArgumentException("Chưa rõ ngân sách là cho cả nhóm hay cho mỗi vé");
    }
  }
}
