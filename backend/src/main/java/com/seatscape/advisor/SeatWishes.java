package com.seatscape.advisor;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.util.Set;

/**
 * Bộ lọc của người dùng. Điền tay hay do AI đọc từ câu nói thì cũng ra đúng một dạng này.
 *
 * @param budget đồng Việt Nam, {@code null} là không giới hạn
 * @param budgetScope bỏ trống được nếu không có ngân sách
 */
public record SeatWishes(
    @NotNull @Positive Integer partySize,
    @Positive Long budget,
    BudgetScope budgetScope,
    @NotNull Boolean mustSitTogether,
    @NotNull DistancePreference distancePreference,
    @NotNull Set<@NotNull Priority> priorities) {

  /** Trả bao nhiêu cho nhóm này thì đem so với ngân sách. */
  long costOf(SeatGroup group) {
    return budgetScope == BudgetScope.PER_TICKET ? group.highestPrice() : group.total();
  }

  boolean affords(SeatGroup group) {
    return budget == null || costOf(group) <= budget;
  }
}
