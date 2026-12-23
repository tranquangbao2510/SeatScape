package com.seatscape.advisor;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Ghế hợp ý người dùng tới đâu, từ 0 đến 100. Điểm gốc của ghế không đổi: ở đây chỉ lấy trung bình
 * của điểm đó với những điều người dùng coi trọng.
 */
final class SeatFit {

  /** Điểm tổng của ghế nặng gấp đôi mỗi điều người dùng nêu ra. */
  private static final int SCORE_WEIGHT = 2;

  private final SeatWishes wishes;
  private final Map<Double, Double> depthByDistance;

  SeatFit(List<OfferedSeat> allSeats, SeatWishes wishes) {
    this.wishes = wishes;
    this.depthByDistance = depthByDistance(allSeats);
  }

  /**
   * 0 là ghế gần nhất phòng, 1 là xa nhất. Tính theo thứ hạng chứ không theo mét, nên dùng được cho
   * cả rạp phim lẫn concert. Các ghế xa bằng nhau thì cùng hạng.
   */
  private static Map<Double, Double> depthByDistance(List<OfferedSeat> seats) {
    double[] sorted = seats.stream().mapToDouble(OfferedSeat::distance).sorted().toArray();
    double last = Math.max(1, sorted.length - 1);
    Map<Double, Double> depths = new HashMap<>();
    int start = 0;
    while (start < sorted.length) {
      int end = start;
      while (end + 1 < sorted.length && sorted[end + 1] == sorted[start]) end++;
      depths.put(sorted[start], (start + end) / 2.0 / last);
      start = end + 1;
    }
    return depths;
  }

  double of(OfferedSeat seat) {
    double sum = SCORE_WEIGHT * seat.score();
    int weight = SCORE_WEIGHT;
    for (Priority priority : wishes.priorities()) {
      sum +=
          switch (priority) {
            case CENTER -> seat.offAxisScore();
            case CLEAR_VIEW -> seat.cValueScore();
            case EASY_ON_NECK -> seat.elevationScore();
          };
      weight++;
    }
    if (wishes.distancePreference() != DistancePreference.ANY) {
      double depth = depthByDistance.get(seat.distance());
      sum +=
          switch (wishes.distancePreference()) {
            case NEAR -> 100 * (1 - depth);
            case FAR -> 100 * depth;
            case MEDIUM -> 100 * (1 - 2 * Math.abs(depth - 0.5));
            case ANY -> 0;
          };
      weight++;
    }
    return sum / weight;
  }

  /**
   * Trung bình của điểm trung bình và điểm ghế tệ nhất, để không ai trong nhóm phải ngồi chỗ quá
   * dở. Làm tròn tới một số lẻ, để hai nhóm đối xứng nhau bằng điểm thật sự.
   */
  double of(List<OfferedSeat> group) {
    var fits = group.stream().mapToDouble(this::of).summaryStatistics();
    return Math.round((fits.getAverage() + fits.getMin()) / 2 * 10) / 10.0;
  }
}
