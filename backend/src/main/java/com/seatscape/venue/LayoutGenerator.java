package com.seatscape.venue;

import com.seatscape.venue.LayoutConfig.Section;
import java.util.ArrayList;
import java.util.List;

/**
 * Sinh ghế và bậc sàn từ cấu hình. Chỉ tính toán, không đọc gì bên ngoài, nên cùng cấu hình luôn
 * cho cùng kết quả.
 *
 * <p>Hàng A gần màn hình nhất. Ghế số 1 ở bên trái khi ngồi nhìn lên màn hình.
 */
final class LayoutGenerator {

  /** Từ tâm ghế tới mép sau của bậc. Phần còn lại của bậc nằm phía trước, làm chỗ để chân. */
  private static final double SEAT_TO_TIER_BACK = 0.4;

  private LayoutGenerator() {}

  static List<SeatPosition> seats(LayoutConfig config) {
    List<SeatPosition> seats = new ArrayList<>();
    for (Section section : config.sections()) {
      for (int row = 0; row < section.rows(); row++) {
        for (int number = 1; number <= section.seatsPerRow(); number++) {
          seats.add(
              new SeatPosition(
                  section.code(),
                  rowLabel(row),
                  number,
                  roundToMillimetre(seatX(section, number)),
                  roundToMillimetre(rowY(section, row)),
                  roundToMillimetre(rowZ(section, row)),
                  1 + aislesBefore(section, number)));
        }
      }
    }
    return seats;
  }

  static List<Tier> tiers(LayoutConfig config) {
    List<Tier> tiers = new ArrayList<>();
    for (Section section : config.sections()) {
      List<Tier.Aisle> aisles =
          section.aislesAfterSeat().stream().map(seat -> aisleAfter(section, seat)).toList();
      double seatToBack = Math.min(SEAT_TO_TIER_BACK, section.rowDepth() / 2);
      for (int row = 0; row < section.rows(); row++) {
        double backZ = rowZ(section, row) + seatToBack;
        tiers.add(
            new Tier(
                section.code(),
                rowLabel(row),
                roundToMillimetre(rowY(section, row)),
                roundToMillimetre(backZ - section.rowDepth()),
                roundToMillimetre(backZ),
                aisles));
      }
    }
    return tiers;
  }

  /** 0 thành A, 25 thành Z, 26 thành AA, giống tên cột trong Excel. */
  static String rowLabel(int index) {
    StringBuilder label = new StringBuilder();
    for (int i = index; i >= 0; i = i / 26 - 1) {
      label.insert(0, (char) ('A' + i % 26));
    }
    return label.toString();
  }

  private static double rowY(Section section, int row) {
    return row * section.riserHeight();
  }

  private static double rowZ(Section section, int row) {
    return section.firstRowZ() + row * section.rowDepth();
  }

  /** Cả hàng, tính luôn lối đi, được đặt cân giữa trục x = 0. */
  private static double seatX(Section section, int number) {
    return distanceFromFirstSeat(section, number)
        - distanceFromFirstSeat(section, section.seatsPerRow()) / 2;
  }

  private static double distanceFromFirstSeat(Section section, int number) {
    return (number - 1) * section.seatSpacing()
        + aislesBefore(section, number) * section.aisleWidth();
  }

  private static int aislesBefore(Section section, int number) {
    return (int) section.aislesAfterSeat().stream().filter(seat -> seat < number).count();
  }

  private static Tier.Aisle aisleAfter(Section section, int seat) {
    double middle = (seatX(section, seat) + seatX(section, seat + 1)) / 2;
    return new Tier.Aisle(roundToMillimetre(middle), section.aisleWidth());
  }

  /**
   * Bỏ sai số của phép tính số thực. Làm tròn theo trị tuyệt đối để hai ghế đối xứng vẫn đối xứng.
   */
  private static double roundToMillimetre(double metres) {
    double rounded = Math.round(Math.abs(metres) * 1000) / 1000.0;
    return metres < 0 && rounded != 0 ? -rounded : rounded;
  }
}
