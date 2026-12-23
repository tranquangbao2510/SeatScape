package com.seatscape.venue;

import com.seatscape.venue.LayoutConfig.ArcSection;
import com.seatscape.venue.LayoutConfig.Section;
import com.seatscape.venue.LayoutConfig.StraightSection;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.DoubleStream;
import java.util.stream.IntStream;

/** Một hàng ghế: biết ghế của nó nằm ở đâu, bậc bên dưới ra sao, và tia nhìn nào cắt qua nó. */
sealed interface SeatRow {

  /** Từ tâm ghế tới mép sau của bậc. Phần còn lại của bậc nằm phía trước, làm chỗ để chân. */
  double SEAT_TO_TIER_BACK = 0.4;

  Section section();

  int index();

  List<SeatPosition> seats();

  Tier tier();

  /**
   * Đi từ điểm {@code from} thẳng tới {@code to} trên mặt bằng thì cắt hàng này ở những phần nào
   * của đường đi, tính từ 0 đến 1. Hàng cong có thể bị cắt hai lần.
   */
  DoubleStream crossings(Point from, Point to);

  record Point(double x, double z) {}

  static SeatRow of(Section section, int index) {
    return switch (section) {
      case StraightSection straight -> new Straight(straight, index);
      case ArcSection arc -> new Arc(arc, index);
    };
  }

  /** 0 thành A, 25 thành Z, 26 thành AA, giống tên cột trong Excel. */
  static String label(int index) {
    StringBuilder label = new StringBuilder();
    for (int i = index; i >= 0; i = i / 26 - 1) {
      label.insert(0, (char) ('A' + i % 26));
    }
    return label.toString();
  }

  default String label() {
    return label(index());
  }

  default double y() {
    return round(section().firstRowY() + index() * section().riserHeight());
  }

  private static double seatToBack(Section section) {
    return Math.min(SEAT_TO_TIER_BACK, section.rowDepth() / 2);
  }

  /**
   * Làm tròn tới phần nghìn (milimét, hoặc phần nghìn độ) để bỏ sai số của phép tính số thực. Làm
   * tròn theo trị tuyệt đối để hai ghế đối xứng vẫn đối xứng.
   */
  private static double round(double value) {
    double rounded = Math.round(Math.abs(value) * 1000) / 1000.0;
    return value < 0 && rounded != 0 ? -rounded : rounded;
  }

  record Straight(StraightSection section, int index) implements SeatRow {

    private double z() {
      return section.firstRowZ() + index * section.rowDepth();
    }

    @Override
    public List<SeatPosition> seats() {
      return IntStream.rangeClosed(1, section.seatsPerRow())
          .mapToObj(number ->
              new SeatPosition(
                  section.code(),
                  label(),
                  number,
                  round(seatX(number)),
                  y(),
                  round(z()),
                  0,
                  1 + aislesBefore(number)))
          .toList();
    }

    @Override
    public Tier tier() {
      double backZ = z() + seatToBack(section);
      return new Tier.Straight(
          section.code(),
          label(),
          y(),
          round(backZ - section.rowDepth()),
          round(backZ),
          round(section.centerX() - halfWidth()),
          round(section.centerX() + halfWidth()),
          section.aislesAfterSeat().stream().map(this::aisleAfter).toList());
    }

    @Override
    public DoubleStream crossings(Point from, Point to) {
      double share = (from.z() - round(z())) / (from.z() - to.z());
      double x = from.x() + share * (to.x() - from.x());
      boolean hits = share >= 0 && share <= 1 && Math.abs(x - section.centerX()) <= halfWidth();
      return hits ? DoubleStream.of(share) : DoubleStream.empty();
    }

    /** Cả hàng, tính luôn lối đi, được đặt cân hai bên {@code centerX}. */
    private double seatX(int number) {
      double middle = distanceFromFirstSeat(section.seatsPerRow()) / 2;
      return section.centerX() + distanceFromFirstSeat(number) - middle;
    }

    private double halfWidth() {
      return (distanceFromFirstSeat(section.seatsPerRow()) + section.seatSpacing()) / 2;
    }

    private double distanceFromFirstSeat(int number) {
      return (number - 1) * section.seatSpacing() + aislesBefore(number) * section.aisleWidth();
    }

    private int aislesBefore(int number) {
      return (int) section.aislesAfterSeat().stream().filter(seat -> seat < number).count();
    }

    private Tier.Straight.Aisle aisleAfter(int seat) {
      double middle = (seatX(seat) + seatX(seat + 1)) / 2;
      return new Tier.Straight.Aisle(round(middle), section.aisleWidth());
    }
  }

  /** Góc trong hàng cong tính từ trục giữa, dương là bên phải khi ngồi nhìn lên sân khấu. */
  record Arc(ArcSection section, int index) implements SeatRow {

    private double radius() {
      return section.radius(index);
    }

    @Override
    public List<SeatPosition> seats() {
      int perBlock = section.seatsPerBlock(index);
      double step = section.seatSpacing() / radius();
      List<SeatPosition> seats = new ArrayList<>();
      for (int block = 0; block < section.blocks(); block++) {
        double middle = (block - (section.blocks() - 1) / 2.0) * section.blockSweep();
        for (int i = 0; i < perBlock; i++) {
          double angle = middle + (i - (perBlock - 1) / 2.0) * step;
          seats.add(
              new SeatPosition(
                  section.code(),
                  label(),
                  block * perBlock + i + 1,
                  round(radius() * Math.sin(angle)),
                  y(),
                  round(radius() * Math.cos(angle)),
                  round(Math.toDegrees(angle)),
                  block + 1));
        }
      }
      return seats;
    }

    @Override
    public Tier tier() {
      double outer = radius() + seatToBack(section);
      List<Double> aisles =
          IntStream.range(1, section.blocks())
              .mapToObj(
                  i -> round(Math.toDegrees((i - section.blocks() / 2.0) * section.blockSweep())))
              .toList();
      return new Tier.Arc(
          section.code(),
          label(),
          y(),
          round(outer - section.rowDepth()),
          round(outer),
          round(section.sweepDegrees() / 2),
          aisles,
          section.aisleWidth());
    }

    /** Giải |from + share * (to - from)| = bán kính. */
    @Override
    public DoubleStream crossings(Point from, Point to) {
      double dx = to.x() - from.x();
      double dz = to.z() - from.z();
      double a = dx * dx + dz * dz;
      double halfB = from.x() * dx + from.z() * dz;
      double c = from.x() * from.x() + from.z() * from.z() - radius() * radius();
      double discriminant = halfB * halfB - a * c;
      if (discriminant < 0) {
        return DoubleStream.empty();
      }
      double root = Math.sqrt(discriminant);
      double halfSweep = Math.toRadians(section.sweepDegrees() / 2);
      return DoubleStream.of((-halfB - root) / a, (-halfB + root) / a)
          .filter(share -> share >= 0 && share <= 1)
          .filter(share ->
              Math.abs(Math.atan2(from.x() + share * dx, from.z() + share * dz)) <= halfSweep);
    }
  }
}
