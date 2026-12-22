package com.seatscape.venue;

import java.util.List;

/**
 * Bậc sàn bên dưới một hàng ghế.
 *
 * @param y độ cao mặt bậc
 * @param frontZ mép phía màn hình
 * @param backZ mép phía cuối phòng
 */
public record Tier(
    String section, String row, double y, double frontZ, double backZ, List<Aisle> aisles) {

  /** Lối đi cắt ngang hàng ghế, {@code x} là đường giữa lối đi. */
  public record Aisle(double x, double width) {}
}
