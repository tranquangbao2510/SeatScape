package com.seatscape.venue;

import com.seatscape.venue.LayoutConfig.Focus;
import java.util.ArrayList;
import java.util.List;

/**
 * Đo và chấm điểm tầm nhìn của từng ghế. Chỉ tính toán, không đọc gì bên ngoài.
 *
 * <p>Số đo được làm tròn trước rồi mới chấm, để cầm số trên màn hình tính tay cũng ra đúng điểm đó.
 */
final class SeatScorer {

  private SeatScorer() {}

  /**
   * @param seats kết quả của {@link LayoutGenerator#seats}, từng hàng một, hàng trước đứng trước
   * @return điểm nhìn theo đúng thứ tự của {@code seats}
   */
  static List<SeatView> score(
      LayoutConfig layout, List<SeatPosition> seats, ScoringFormula formula) {
    List<SeatView> views = new ArrayList<>(seats.size());
    SeatPosition rowInFront = null;
    SeatPosition previous = null;
    for (SeatPosition seat : seats) {
      if (previous == null || !previous.section().equals(seat.section())) {
        rowInFront = null;
      } else if (!previous.row().equals(seat.row())) {
        rowInFront = previous;
      }
      views.add(view(layout, seat, rowInFront, formula));
      previous = seat;
    }
    return views;
  }

  private static SeatView view(
      LayoutConfig layout, SeatPosition seat, SeatPosition rowInFront, ScoringFormula formula) {
    Focus focus = layout.focus();
    // Vector từ mắt tới tâm màn hình. Màn hình nằm phía Z âm nên lấy ngược dấu cho dễ đọc.
    double right = focus.x() - seat.x();
    double up = focus.y() - (seat.y() + layout.eyeHeight());
    double ahead = seat.z() - focus.z();

    double distance = round(Math.hypot(Math.hypot(right, up), ahead), 100);
    double horizontalAngle = round(angleAcross(right, up, ahead, focus.width() / 2), 10);
    double offAxisAngle = round(Math.toDegrees(Math.atan2(-right, ahead)), 10);
    double elevationAngle = round(Math.toDegrees(Math.atan2(up, Math.hypot(right, ahead))), 10);
    Integer cValueMm = rowInFront == null ? null : cValueMm(layout, seat, rowInFront);

    var scores =
        new SeatView.Scores(
            formula.horizontalAngle().scoreOf(horizontalAngle),
            formula.offAxisAngle().scoreOf(Math.abs(offAxisAngle)),
            formula.elevationAngle().scoreOf(elevationAngle),
            cValueMm == null ? 100 : formula.cValueMm().scoreOf(cValueMm));
    return new SeatView(
        distance,
        horizontalAngle,
        offAxisAngle,
        elevationAngle,
        cValueMm,
        scores,
        formula.total(scores));
  }

  /** Góc (độ) giữa hai tia từ mắt tới mép trái và mép phải của màn hình, ở độ cao tâm màn hình. */
  private static double angleAcross(double right, double up, double ahead, double halfWidth) {
    double toLeftEdge = right - halfWidth;
    double toRightEdge = right + halfWidth;
    double dot = toLeftEdge * toRightEdge + up * up + ahead * ahead;
    // Diện tích hình bình hành tạo bởi hai tia: bề ngang màn hình nhân khoảng cách tới đường ngang.
    double cross = 2 * halfWidth * Math.hypot(up, ahead);
    return Math.toDegrees(Math.atan2(cross, dot));
  }

  /**
   * C = D * (N + R) / (D + T) - R, với điểm cần nhìn là mép dưới màn hình. Công thức giả định người
   * hàng trước ngồi ngay trước mặt, nên mọi ghế trong một hàng thẳng có cùng giá trị.
   */
  private static int cValueMm(LayoutConfig layout, SeatPosition seat, SeatPosition rowInFront) {
    Focus focus = layout.focus();
    double screenBottom = focus.y() - focus.height() / 2;
    double d = rowInFront.z() - focus.z();
    double r = rowInFront.y() + layout.eyeHeight() - screenBottom;
    double n = seat.y() - rowInFront.y();
    double t = seat.z() - rowInFront.z();
    return (int) Math.round((d * (n + r) / (d + t) - r) * 1000);
  }

  /** Làm tròn theo trị tuyệt đối để hai ghế đối xứng vẫn đối xứng. */
  private static double round(double value, int stepsPerUnit) {
    double rounded = Math.round(Math.abs(value) * stepsPerUnit) / (double) stepsPerUnit;
    return value < 0 && rounded != 0 ? -rounded : rounded;
  }
}
