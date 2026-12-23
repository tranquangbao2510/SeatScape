package com.seatscape.venue;

/**
 * Tầm nhìn từ một ghế: số đo thô, điểm từng tiêu chí và điểm tổng.
 *
 * @param distance mét, từ mắt tới tâm màn hình hoặc sân khấu
 * @param horizontalAngle độ, bề ngang màn hình hoặc sân khấu chiếm bao nhiêu trong tầm mắt
 * @param offAxisAngle độ, ghế lệch khỏi trục giữa. Âm là lệch trái, dương là lệch phải
 * @param elevationAngle độ, từ tầm mắt tới tâm đó. Dương là ngước lên, âm là nhìn xuống
 * @param cValueMm tia nhìn tới mép dưới màn hình hoặc mặt sân khấu cao hơn mắt người hàng trước bao
 *     nhiêu milimét. {@code null} nếu không có ai phía trước
 */
public record SeatView(
    double distance,
    double horizontalAngle,
    double offAxisAngle,
    double elevationAngle,
    Integer cValueMm,
    Scores scores,
    int score) {

  /**
   * Điểm từng tiêu chí, từ 0 đến 100. {@code null} nếu loại khán phòng này không chấm tiêu chí đó.
   */
  public record Scores(
      Integer distance,
      Integer horizontalAngle,
      int offAxisAngle,
      int elevationAngle,
      int cValueMm) {}
}
