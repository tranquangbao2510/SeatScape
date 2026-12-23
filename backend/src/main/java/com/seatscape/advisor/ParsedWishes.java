package com.seatscape.advisor;

import java.util.Set;

/**
 * Những gì hiểu được từ câu nói. Khác {@link SeatWishes} ở chỗ còn thiếu cũng được, để người dùng
 * điền nốt.
 *
 * @param partySize {@code null} nếu câu không nói đi mấy người
 * @param budget {@code null} nếu câu không nói tới tiền
 * @param budgetScope {@code null} khi không có ngân sách
 */
record ParsedWishes(
    Integer partySize,
    Long budget,
    BudgetScope budgetScope,
    boolean mustSitTogether,
    DistancePreference distancePreference,
    Set<Priority> priorities) {

  private static final int MAX_PARTY_SIZE = 1000;
  private static final long MIN_BUDGET = 1_000;
  private static final long MAX_BUDGET = 1_000_000_000;

  /**
   * AI trả về gì cũng phải qua đây. Số người vô lý thì để trống cho người dùng điền. Ngân sách vô
   * lý thì bỏ cả câu trả lời: để trống nghĩa là không giới hạn, sẽ gợi ý ghế quá đắt. Đi một mình
   * thì cả nhóm hay mỗi vé cũng như nhau, khỏi hỏi lại.
   */
  ParsedWishes {
    if (partySize != null && (partySize < 1 || partySize > MAX_PARTY_SIZE)) partySize = null;
    if (budget != null && budget == 0) budget = null;
    if (budget != null && (budget < MIN_BUDGET || budget > MAX_BUDGET)) {
      throw new IllegalArgumentException("Ngân sách vô lý");
    }
    if (budget == null) {
      budgetScope = null;
    } else if (partySize != null && partySize == 1) {
      budgetScope = BudgetScope.TOTAL;
    } else if (budgetScope == null) {
      budgetScope = BudgetScope.UNKNOWN;
    }
    if (distancePreference == null) distancePreference = DistancePreference.ANY;
    priorities = priorities == null ? Set.of() : Set.copyOf(priorities);
  }
}
