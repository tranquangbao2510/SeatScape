package com.seatscape.venue;

/**
 * Tầm nhìn từ một ghế: số đo thô, điểm từng tiêu chí và điểm tổng.
 *
 * @param distance mét, từ mắt tới tâm màn hình
 * @param horizontalAngle độ, bề ngang màn hình chiếm bao nhiêu trong tầm mắt
 * @param offAxisAngle độ, ghế lệch khỏi trục giữa. Âm là lệch trái, dương là lệch phải
 * @param elevationAngle độ, từ tầm mắt tới tâm màn hình. Dương là ngước lên, âm là nhìn xuống
 * @param cValueMm tia nhìn tới mép dưới màn hình cao hơn mắt người hàng trước bao nhiêu milimét.
 *     {@code null} nếu là hàng đầu
 */
public record SeatView(
    double distance,
    double horizontalAngle,
    double offAxisAngle,
    double elevationAngle,
    Integer cValueMm,
    Scores scores,
    int score) {

  /** Điểm từng tiêu chí, từ 0 đến 100. */
  public record Scores(int horizontalAngle, int offAxisAngle, int elevationAngle, int cValueMm) {}
}
