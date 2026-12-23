package com.seatscape.venue;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

/**
 * Cách đổi số đo thành điểm cho một loại khán phòng, đọc từ {@code resources/scoring}. Tạo được đối
 * tượng này nghĩa là công thức hợp lệ.
 *
 * <p>Cỡ của thứ cần xem được chấm qua một trong hai tiêu chí: rạp phim chấm góc nhìn ngang vì màn
 * hình to nhỏ tuỳ phòng, concert chấm khoảng cách vì người trên sân khấu phòng nào cũng cỡ đó. Tiêu
 * chí không chấm thì bỏ hẳn khỏi file.
 *
 * @param version đổi số trong công thức thì đổi luôn tên này, để biết điểm được tính bằng bản nào
 */
public record ScoringFormula(
    String version,
    Criterion distance,
    Criterion horizontalAngle,
    Criterion offAxisAngle,
    Criterion elevationAngle,
    Criterion cValueMm) {

  private static final int TOTAL_WEIGHT = 100;

  public ScoringFormula {
    require(version != null && !version.isBlank(), "thiếu version");
    require(
        (distance == null) != (horizontalAngle == null),
        "cần đúng một trong hai mục distance và horizontalAngle");
    require(offAxisAngle != null, "thiếu offAxisAngle");
    require(elevationAngle != null, "thiếu elevationAngle");
    require(cValueMm != null, "thiếu cValueMm");
    int total =
        weightOf(distance)
            + weightOf(horizontalAngle)
            + offAxisAngle.weight()
            + elevationAngle.weight()
            + cValueMm.weight();
    require(total == TOTAL_WEIGHT, "tổng weight phải là 100, đang là " + total);
  }

  /** Trung bình có trọng số, làm tròn thành số nguyên. */
  int total(SeatView.Scores scores) {
    int size =
        distance != null
            ? scores.distance() * distance.weight()
            : scores.horizontalAngle() * horizontalAngle.weight();
    int sum =
        size
            + scores.offAxisAngle() * offAxisAngle.weight()
            + scores.elevationAngle() * elevationAngle.weight()
            + scores.cValueMm() * cValueMm.weight();
    return Math.round((float) sum / TOTAL_WEIGHT);
  }

  private static int weightOf(Criterion criterion) {
    return criterion == null ? 0 : criterion.weight();
  }

  /**
   * Một tiêu chí.
   *
   * @param weight phần trăm trong điểm tổng
   * @param curve các mốc theo số đo tăng dần. Giữa hai mốc thì nối bằng đường thẳng, ngoài hai đầu
   *     thì giữ điểm của mốc ngoài cùng
   */
  public record Criterion(int weight, List<Point> curve) {

    public Criterion {
      require(weight >= 0 && weight <= TOTAL_WEIGHT, "weight phải từ 0 đến 100");
      require(curve != null && !curve.isEmpty(), "curve cần ít nhất một mốc");
      curve = List.copyOf(curve);
      for (int i = 1; i < curve.size(); i++) {
        require(curve.get(i - 1).at() < curve.get(i).at(), "curve phải có at tăng dần");
      }
    }

    int scoreOf(double measured) {
      Point previous = curve.getFirst();
      if (measured <= previous.at()) {
        return previous.score();
      }
      for (Point next : curve) {
        if (measured <= next.at()) {
          return between(previous, next, measured);
        }
        previous = next;
      }
      return previous.score();
    }
  }

  /**
   * Tính bằng số thập phân đúng như tính tay. Dùng double thì 53,5 có thể thành 53,4999 và bị làm
   * tròn xuống 53.
   */
  private static int between(Point from, Point to, double measured) {
    BigDecimal start = BigDecimal.valueOf(from.at());
    BigDecimal width = BigDecimal.valueOf(to.at()).subtract(start);
    BigDecimal walked = BigDecimal.valueOf(measured).subtract(start);
    return walked
        .multiply(BigDecimal.valueOf(to.score() - from.score()))
        .add(width.multiply(BigDecimal.valueOf(from.score())))
        .divide(width, 0, RoundingMode.HALF_UP)
        .intValueExact();
  }

  /** Số đo {@code at} được {@code score} điểm. */
  public record Point(double at, int score) {
    public Point {
      require(Double.isFinite(at), "at phải là số hữu hạn");
      require(score >= 0 && score <= 100, "score phải từ 0 đến 100");
    }
  }

  private static void require(boolean condition, String message) {
    if (!condition) {
      throw new IllegalArgumentException("Công thức chấm điểm sai: " + message);
    }
  }
}
