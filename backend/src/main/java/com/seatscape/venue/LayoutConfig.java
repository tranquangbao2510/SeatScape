package com.seatscape.venue;

import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Cấu hình một khán phòng. Đơn vị là mét, trục Y hướng lên, khán giả ở phía Z dương và nhìn về phía
 * Z âm. Tạo được đối tượng này nghĩa là cấu hình hợp lệ.
 *
 * @param outdoor sân ngoài trời: không có tường, trần, khán đài là giàn dựng trên bãi cỏ
 * @param eyeHeight độ cao mắt người ngồi so với sàn tại hàng ghế
 * @param stage chỉ có ở phòng concert, {@code null} ở rạp phim
 */
public record LayoutConfig(
    int version,
    VenueType type,
    boolean outdoor,
    double eyeHeight,
    Focus focus,
    Stage stage,
    List<Section> sections) {

  /** Mã dành cho phòng chỉ có một khu, nên giao diện không cần nói ghế thuộc khu nào. */
  static final String ONLY_SECTION = "MAIN";

  private static final int SUPPORTED_VERSION = 1;
  private static final int MAX_ROWS = 100;
  private static final int MAX_SEATS_PER_ROW = 200;
  private static final double MIN_ROW_DEPTH = 0.6;

  public LayoutConfig {
    require(version == SUPPORTED_VERSION, "version phải là " + SUPPORTED_VERSION);
    require(type != null, "thiếu type");
    requirePositive(eyeHeight, "eyeHeight");
    require(focus != null, "thiếu focus");
    require(focus.z() <= 0, "focus.z không được lớn hơn 0, vì khán giả ngồi ở phía Z dương");
    require(
        (stage != null) == (type == VenueType.CONCERT),
        "phòng CONCERT phải có stage, CINEMA thì không");
    require(sections != null && !sections.isEmpty(), "cần ít nhất một khu ghế");
    sections = List.copyOf(sections);
    Set<String> codes = new HashSet<>();
    for (Section section : sections) {
      require(codes.add(section.code()), section.code() + " bị trùng tên với khu khác");
      require(
          sections.size() == 1 || !section.code().equals(ONLY_SECTION),
          "mã " + ONLY_SECTION + " chỉ dùng khi phòng có một khu");
    }
  }

  /**
   * Thứ khán giả nhìn vào: tâm và kích thước của màn hình, hoặc của vùng nghệ sĩ đứng. Mép dưới là
   * điểm thấp nhất cần thấy.
   */
  public record Focus(double x, double y, double z, double width, double height) {
    public Focus {
      requireFinite(x, "focus.x");
      requireFinite(y, "focus.y");
      requireFinite(z, "focus.z");
      requirePositive(width, "focus.width");
      requirePositive(height, "focus.height");
    }
  }

  /** Sân khấu: mép trước ở z = 0, trải về phía Z âm, cân giữa trục x = 0. */
  public record Stage(double width, double depth, double height) {
    public Stage {
      requirePositive(width, "stage.width");
      requirePositive(depth, "stage.depth");
      requirePositive(height, "stage.height");
    }
  }

  /** Một khu ghế. Thuộc tính {@code shape} trong JSON cho biết khu thuộc loại nào. */
  @JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "shape")
  @JsonSubTypes({
    @JsonSubTypes.Type(value = StraightSection.class, name = "STRAIGHT"),
    @JsonSubTypes.Type(value = ArcSection.class, name = "ARC")
  })
  public sealed interface Section {
    String code();

    SeatType seatType();

    int rows();

    /** Độ cao sàn của hàng đầu. */
    double firstRowY();

    /** Khoảng cách giữa hai hàng. */
    double rowDepth();

    /** Hàng sau cao hơn hàng trước bao nhiêu. */
    double riserHeight();

    /** Khoảng cách giữa tâm hai ghế cạnh nhau. */
    double seatSpacing();

    double aisleWidth();

    RowEnds rowEnds();
  }

  /**
   * Các hàng ghế thẳng, song song với màn hình.
   *
   * @param firstRowZ toạ độ Z của hàng đầu
   * @param centerX toạ độ X của giữa hàng, 0 là ngay trục giữa. Dương là bên phải khi ngồi nhìn lên
   * @param aislesAfterSeat có lối đi ngay sau các ghế số này, tăng dần
   * @param rowEnds bỏ trống là ra được cả hai đầu
   */
  public record StraightSection(
      String code,
      SeatType seatType,
      int rows,
      int seatsPerRow,
      double firstRowY,
      double firstRowZ,
      double centerX,
      double rowDepth,
      double riserHeight,
      double seatSpacing,
      List<Integer> aislesAfterSeat,
      double aisleWidth,
      RowEnds rowEnds)
      implements Section {

    public StraightSection {
      String at =
          requireCommon(code, seatType, rows, firstRowY, rowDepth, riserHeight, seatSpacing);
      require(
          seatsPerRow >= 1 && seatsPerRow <= MAX_SEATS_PER_ROW,
          at + "seatsPerRow phải từ 1 đến " + MAX_SEATS_PER_ROW);
      requirePositive(firstRowZ, at + "firstRowZ");
      requireFinite(centerX, at + "centerX");
      requirePositive(aisleWidth, at + "aisleWidth");
      rowEnds = rowEnds == null ? RowEnds.OPEN : rowEnds;
      aislesAfterSeat = aislesAfterSeat == null ? List.of() : List.copyOf(aislesAfterSeat);
      int previous = 0;
      for (int seat : aislesAfterSeat) {
        require(
            seat > previous && seat < seatsPerRow,
            at + "aislesAfterSeat phải tăng dần và nằm giữa hai ghế trong hàng");
        previous = seat;
      }
    }
  }

  /**
   * Các hàng ghế cong quanh điểm (0, 0), tức là giữa mép trước sân khấu, ghế nào cũng quay mặt về
   * điểm đó. Lối đi chia khu thành các múi bằng nhau. Hàng càng ra ngoài càng dài nên càng nhiều
   * ghế.
   *
   * @param firstRowRadius từ tâm tới hàng đầu
   * @param sweepDegrees góc quét của cả khu, cân hai bên trục giữa
   * @param blocks số múi ghế
   * @param rowEnds bỏ trống là ra được cả hai đầu
   */
  public record ArcSection(
      String code,
      SeatType seatType,
      int rows,
      double firstRowY,
      double firstRowRadius,
      double rowDepth,
      double riserHeight,
      double sweepDegrees,
      int blocks,
      double seatSpacing,
      double aisleWidth,
      RowEnds rowEnds)
      implements Section {

    /** Quá nửa vòng tròn thì có ghế nằm sau mép sân khấu. */
    private static final double MAX_SWEEP = 180;

    public ArcSection {
      String at =
          requireCommon(code, seatType, rows, firstRowY, rowDepth, riserHeight, seatSpacing);
      requirePositive(firstRowRadius, at + "firstRowRadius");
      requirePositive(sweepDegrees, at + "sweepDegrees");
      require(sweepDegrees <= MAX_SWEEP, at + "sweepDegrees không được quá " + MAX_SWEEP);
      require(blocks >= 1, at + "blocks phải từ 1 trở lên");
      requirePositive(aisleWidth, at + "aisleWidth");
      rowEnds = rowEnds == null ? RowEnds.OPEN : rowEnds;
      require(firstRowRadius >= rowDepth, at + "firstRowRadius không được nhỏ hơn rowDepth");
      double sweep = Math.toRadians(sweepDegrees) / blocks;
      require(
          seatsPerBlock(firstRowRadius, sweep, aisleWidth, seatSpacing) >= 1,
          at + "mỗi múi ở hàng đầu phải đủ chỗ cho ít nhất một ghế");
      double lastRowRadius = firstRowRadius + (rows - 1) * rowDepth;
      require(
          blocks * seatsPerBlock(lastRowRadius, sweep, aisleWidth, seatSpacing)
              <= MAX_SEATS_PER_ROW,
          at + "hàng cuối dài quá " + MAX_SEATS_PER_ROW + " ghế");
    }

    double radius(int row) {
      return firstRowRadius + row * rowDepth;
    }

    /** Góc (radian) của một múi. */
    double blockSweep() {
      return Math.toRadians(sweepDegrees) / blocks;
    }

    /** Số ghế trong một múi, sau khi chừa mỗi bên nửa lối đi. */
    int seatsPerBlock(int row) {
      return seatsPerBlock(radius(row), blockSweep(), aisleWidth, seatSpacing);
    }

    private static int seatsPerBlock(
        double radius, double blockSweep, double aisleWidth, double seatSpacing) {
      return (int) ((radius * blockSweep - aisleWidth) / seatSpacing);
    }
  }

  /** Kiểm tra phần chung của mọi khu. Trả về đoạn đầu của câu báo lỗi. */
  private static String requireCommon(
      String code,
      SeatType seatType,
      int rows,
      double firstRowY,
      double rowDepth,
      double riserHeight,
      double seatSpacing) {
    require(code != null && !code.isBlank(), "có khu chưa có tên");
    String at = code + ": ";
    require(seatType != null, at + "thiếu seatType");
    require(rows >= 1 && rows <= MAX_ROWS, at + "rows phải từ 1 đến " + MAX_ROWS);
    requireNotNegative(firstRowY, at + "firstRowY");
    requireAtLeast(rowDepth, MIN_ROW_DEPTH, at + "rowDepth");
    requireNotNegative(riserHeight, at + "riserHeight");
    requireAtLeast(seatSpacing, seatType.minSpacing(), at + "seatSpacing của ghế " + seatType);
    return at;
  }

  private static void requireNotNegative(double value, String name) {
    requireFinite(value, name);
    require(value >= 0, name + " không được âm");
  }

  private static void requirePositive(double value, String name) {
    requireFinite(value, name);
    require(value > 0, name + " phải lớn hơn 0");
  }

  private static void requireAtLeast(double value, double min, String name) {
    requireFinite(value, name);
    require(value >= min, name + " phải từ " + min + " trở lên");
  }

  private static void requireFinite(double value, String name) {
    require(Double.isFinite(value), name + " phải là số hữu hạn");
  }

  private static void require(boolean condition, String message) {
    if (!condition) {
      throw new IllegalArgumentException(message);
    }
  }
}
