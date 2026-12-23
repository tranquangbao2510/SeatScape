package com.seatscape.venue;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;

/** Bậc sàn bên dưới một hàng ghế. {@code y} là độ cao mặt bậc. */
@JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "shape")
@JsonSubTypes({
  @JsonSubTypes.Type(value = Tier.Straight.class, name = "STRAIGHT"),
  @JsonSubTypes.Type(value = Tier.Arc.class, name = "ARC")
})
public sealed interface Tier {
  String section();

  String row();

  double y();

  /**
   * @param frontZ mép phía màn hình
   * @param backZ mép phía cuối phòng
   * @param leftX mép trái của khu ghế. Trong nhà thì bậc vẫn trải ra tới tường
   */
  record Straight(
      String section,
      String row,
      double y,
      double frontZ,
      double backZ,
      double leftX,
      double rightX,
      List<Aisle> aisles)
      implements Tier {

    /** Lối đi cắt ngang hàng ghế, {@code x} là đường giữa lối đi. */
    public record Aisle(double x, double width) {}
  }

  /**
   * Bậc cong quanh điểm (0, 0).
   *
   * @param halfSweep độ, bậc trải ra mỗi bên trục giữa bao nhiêu
   * @param aisles góc (độ) của đường giữa từng lối đi. Âm là bên trái
   */
  record Arc(
      String section,
      String row,
      double y,
      double innerRadius,
      double outerRadius,
      double halfSweep,
      List<Double> aisles,
      double aisleWidth)
      implements Tier {}
}
