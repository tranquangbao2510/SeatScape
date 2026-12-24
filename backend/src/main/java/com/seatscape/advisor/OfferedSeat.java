package com.seatscape.advisor;

/**
 * Một ghế của suất diễn: vị trí, giá và điểm đã chấm sẵn.
 *
 * @param segment đoạn ghế giữa hai lối đi
 * @param distance mét, từ mắt tới tâm màn hình hoặc sân khấu
 * @param elevation độ, dương là phải ngước, âm là nhìn xuống
 * @param score điểm tổng, từ 0 đến 100
 */
record OfferedSeat(
    long id,
    String section,
    String row,
    int number,
    int segment,
    double x,
    double y,
    double z,
    long price,
    double distance,
    double elevation,
    int score,
    int offAxisScore,
    int elevationScore,
    int cValueScore) {

  boolean isInRowOf(OfferedSeat other) {
    return section.equals(other.section) && row.equals(other.row);
  }

  /** Ngồi sát ngay bên phải ghế kia, không có lối đi ở giữa. */
  boolean isRightAfter(OfferedSeat other) {
    return isInRowOf(other) && segment == other.segment && number == other.number + 1;
  }

  double squaredDistanceTo(OfferedSeat other) {
    double dx = x - other.x;
    double dy = y - other.y;
    double dz = z - other.z;
    return dx * dx + dy * dy + dz * dz;
  }
}
