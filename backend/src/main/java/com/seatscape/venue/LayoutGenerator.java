package com.seatscape.venue;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

/**
 * Sinh ghế và bậc sàn từ cấu hình. Chỉ tính toán, không đọc gì bên ngoài, nên cùng cấu hình luôn
 * cho cùng kết quả.
 *
 * <p>Hàng A gần màn hình hay sân khấu nhất. Ghế số 1 ở bên trái khi ngồi nhìn lên.
 */
final class LayoutGenerator {

  /** Chỗ tối thiểu cho một ghế (mét): bề ngang, và bề sâu tính cả chỗ để chân. */
  private static final double SEAT_WIDTH = 0.5;

  private static final double SEAT_DEPTH = 0.6;

  /** Hai ghế cách nhau từ mức này trở lên thì quay hướng nào cũng không đè lên nhau. */
  private static final double SAFE_GAP = Math.hypot(SEAT_WIDTH, SEAT_DEPTH);

  private LayoutGenerator() {}

  /** Từng khu một, trong khu thì từ hàng đầu tới hàng cuối. */
  static List<SeatRow> rows(LayoutConfig config) {
    return config.sections().stream()
        .flatMap(section ->
            IntStream.range(0, section.rows()).mapToObj(index -> SeatRow.of(section, index)))
        .toList();
  }

  static List<SeatPosition> seats(LayoutConfig config) {
    return rows(config).stream().flatMap(row -> row.seats().stream()).toList();
  }

  static List<Tier> tiers(LayoutConfig config) {
    return rows(config).stream().map(SeatRow::tier).toList();
  }

  /**
   * Báo lỗi nếu hai khu đặt ghế lên cùng một chỗ. Chia mặt bằng thành ô vuông rồi chỉ so với các ô
   * bên cạnh, để không phải so từng ghế với mọi ghế khác.
   */
  static void requireNoOverlap(LayoutConfig config) {
    record Cell(long x, long z) {}
    Map<Cell, List<SeatPosition>> cells = new HashMap<>();
    for (SeatPosition seat : seats(config)) {
      long cellX = (long) Math.floor(seat.x() / SAFE_GAP);
      long cellZ = (long) Math.floor(seat.z() / SAFE_GAP);
      for (long x = cellX - 1; x <= cellX + 1; x++) {
        for (long z = cellZ - 1; z <= cellZ + 1; z++) {
          for (SeatPosition other : cells.getOrDefault(new Cell(x, z), List.of())) {
            boolean overlaps = isInSpaceOf(seat, other) || isInSpaceOf(other, seat);
            if (overlaps && !seat.section().equals(other.section())) {
              throw new IllegalArgumentException(
                  "Cấu hình khán phòng sai: section %s và %s có ghế chồng lên nhau, ở hàng %s và %s"
                      .formatted(other.section(), seat.section(), other.row(), seat.row()));
            }
          }
        }
      }
      cells.computeIfAbsent(new Cell(cellX, cellZ), key -> new ArrayList<>()).add(seat);
    }
  }

  /** Tâm của {@code other} có lọt vào chỗ của {@code seat} không, tính theo hướng ghế quay. */
  private static boolean isInSpaceOf(SeatPosition seat, SeatPosition other) {
    double yaw = Math.toRadians(seat.yaw());
    double dx = other.x() - seat.x();
    double dz = other.z() - seat.z();
    double sideways = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
    double lengthways = Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw));
    // Toạ độ ghế chỉ chính xác tới milimét, nên cách nhau vừa đúng bằng chỗ tối thiểu thì vẫn được.
    return sideways < SEAT_WIDTH - 0.001 && lengthways < SEAT_DEPTH - 0.001;
  }
}
