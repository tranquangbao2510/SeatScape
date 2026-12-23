package com.seatscape.venue;

import com.seatscape.venue.LayoutConfig.Focus;
import com.seatscape.venue.ScoringFormula.Criterion;
import java.util.ArrayList;
import java.util.List;

/**
 * Đo và chấm điểm tầm nhìn của từng ghế. Chỉ tính toán, không đọc gì bên ngoài.
 *
 * <p>Số đo được làm tròn trước rồi mới chấm, để cầm số trên màn hình tính tay cũng ra đúng điểm đó.
 */
final class SeatScorer {

  private SeatScorer() {}

  /** Điểm nhìn theo đúng thứ tự của {@link LayoutGenerator#seats}. */
  static List<SeatView> score(LayoutConfig layout, ScoringFormula formula) {
    List<SeatRow> rows = LayoutGenerator.rows(layout);
    List<SeatView> views = new ArrayList<>();
    for (SeatRow row : rows) {
      for (SeatPosition seat : row.seats()) {
        views.add(view(layout, seat, cValueMm(layout, rows, row, seat), formula));
      }
    }
    return views;
  }

  private static SeatView view(
      LayoutConfig layout, SeatPosition seat, Integer cValueMm, ScoringFormula formula) {
    Focus focus = layout.focus();
    // Vector từ mắt tới tâm màn hình hoặc sân khấu. Nó nằm phía Z âm nên lấy ngược dấu cho dễ đọc.
    double right = focus.x() - seat.x();
    double up = focus.y() - (seat.y() + layout.eyeHeight());
    double ahead = seat.z() - focus.z();

    double distance = round(Math.hypot(Math.hypot(right, up), ahead), 100);
    double horizontalAngle = round(angleAcross(right, up, ahead, focus.width() / 2), 10);
    double offAxisAngle = round(Math.toDegrees(Math.atan2(-right, ahead)), 10);
    double elevationAngle = round(Math.toDegrees(Math.atan2(up, Math.hypot(right, ahead))), 10);

    var scores =
        new SeatView.Scores(
            scoreOf(formula.distance(), distance),
            scoreOf(formula.horizontalAngle(), horizontalAngle),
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

  private static Integer scoreOf(Criterion criterion, double measured) {
    return criterion == null ? null : criterion.scoreOf(measured);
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
   * C = D * (N + R) / (D + T) - R, với điểm cần nhìn là mép dưới màn hình hoặc mặt sân khấu. Tính
   * với mọi hàng mà tia nhìn cắt qua, ở khu nào cũng tính, rồi lấy hàng che nhiều nhất. Công thức
   * giả định có người ngồi đúng chỗ tia nhìn đi qua. {@code null} nếu không cắt hàng nào.
   */
  private static Integer cValueMm(
      LayoutConfig layout, List<SeatRow> rows, SeatRow own, SeatPosition seat) {
    Focus focus = layout.focus();
    var eye = new SeatRow.Point(seat.x(), seat.z());
    var target = new SeatRow.Point(focus.x(), focus.z());
    double lowest = focus.y() - focus.height() / 2;
    Integer worst = null;
    for (SeatRow row : rows) {
      if (row == own) {
        continue;
      }
      double r = row.y() + layout.eyeHeight() - lowest;
      double n = seat.y() - row.y();
      for (double crossing : row.crossings(eye, target).toArray()) {
        // T / (D + T) chính là phần đường đi từ mắt tới hàng đó, nên D / (D + T) là phần còn lại.
        // Bỏ sai số trước rồi mới làm tròn, để 137,49999999999994 vẫn thành 138 như tính tay.
        double millimetres = round(((1 - crossing) * (n + r) - r) * 1000, 1_000_000);
        int c = (int) Math.round(millimetres);
        worst = worst == null ? c : Math.min(worst, c);
      }
    }
    return worst;
  }

  /** Làm tròn theo trị tuyệt đối để hai ghế đối xứng vẫn đối xứng. */
  private static double round(double value, int stepsPerUnit) {
    double rounded = Math.round(Math.abs(value) * stepsPerUnit) / (double) stepsPerUnit;
    return value < 0 && rounded != 0 ? -rounded : rounded;
  }
}
