package com.seatscape.venue;

/** Mẫu ghế của một khu. Hình 3D của từng mẫu nằm ở frontend. */
public enum SeatType {
  /** Ghế rạp phim nệm đỏ, hai ghế cạnh nhau chung một tay vịn. */
  ROCKER(0.6),
  /** Ghế cố định trong nhà hát, hai ghế cạnh nhau chung một tay vịn. */
  ARENA(0.6),
  /** Ghế gấp khung thép của sân tự dựng, không có tay vịn. */
  FOLDING(0.5);

  private final double minSpacing;

  SeatType(double minSpacing) {
    this.minSpacing = minSpacing;
  }

  /** Tâm hai ghế gần nhau hơn mức này (mét) thì hình ghế đè lên nhau. */
  double minSpacing() {
    return minSpacing;
  }
}
