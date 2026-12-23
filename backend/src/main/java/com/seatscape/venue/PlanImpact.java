package com.seatscape.venue;

import java.util.List;

/**
 * Sơ đồ mới đụng tới những ghế nào đang có người giữ hoặc đã bán, ở các suất chưa diễn xong.
 *
 * @param lost ghế không còn trong sơ đồ mới. Còn ghế nào ở đây thì không lưu được
 * @param moved ghế vẫn còn nhưng nằm chỗ khác, nên người mua không ngồi đúng chỗ đã xem
 */
public record PlanImpact(List<TakenSeat> lost, List<TakenSeat> moved) {

  public record TakenSeat(String section, String row, int number, boolean isSold) {}
}
