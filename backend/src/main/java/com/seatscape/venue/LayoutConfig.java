package com.seatscape.venue;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Cấu hình một khán phòng. Đơn vị là mét, trục Y hướng lên, khán giả ở phía Z dương và nhìn về phía
 * Z âm. Tạo được đối tượng này nghĩa là cấu hình hợp lệ.
 *
 * @param eyeHeight độ cao mắt người ngồi so với sàn tại hàng ghế
 */
public record LayoutConfig(
    int version, VenueType type, double eyeHeight, Focus focus, List<Section> sections) {

  private static final int SUPPORTED_VERSION = 1;
  private static final int MAX_ROWS = 100;
  private static final int MAX_SEATS_PER_ROW = 200;
  private static final double MIN_ROW_DEPTH = 0.6;
  private static final double MIN_SEAT_SPACING = 0.4;

  public LayoutConfig {
    require(version == SUPPORTED_VERSION, "version phải là " + SUPPORTED_VERSION);
    require(type != null, "thiếu type");
    requirePositive(eyeHeight, "eyeHeight");
    require(focus != null, "thiếu focus");
    require(sections != null && !sections.isEmpty(), "cần ít nhất một section");
    sections = List.copyOf(sections);
    Set<String> codes = new HashSet<>();
    for (Section section : sections) {
      require(codes.add(section.code()), "section " + section.code() + " bị trùng mã");
      require(
          section.firstRowZ() > focus.z(),
          "section " + section.code() + ": firstRowZ phải lớn hơn focus.z");
    }
  }

  /** Thứ khán giả nhìn vào: tâm và kích thước của màn hình. */
  public record Focus(double x, double y, double z, double width, double height) {
    public Focus {
      requireFinite(x, "focus.x");
      requireFinite(y, "focus.y");
      requireFinite(z, "focus.z");
      requirePositive(width, "focus.width");
      requirePositive(height, "focus.height");
    }
  }

  public enum Shape {
    /** Các hàng ghế thẳng, song song với màn hình. */
    STRAIGHT
  }

  /**
   * Một khu ghế.
   *
   * @param firstRowZ toạ độ Z của hàng đầu
   * @param rowDepth khoảng cách giữa hai hàng
   * @param riserHeight hàng sau cao hơn hàng trước bao nhiêu
   * @param seatSpacing khoảng cách giữa tâm hai ghế cạnh nhau
   * @param aislesAfterSeat có lối đi ngay sau các ghế số này, tăng dần
   */
  public record Section(
      String code,
      Shape shape,
      int rows,
      int seatsPerRow,
      double firstRowZ,
      double rowDepth,
      double riserHeight,
      double seatSpacing,
      List<Integer> aislesAfterSeat,
      double aisleWidth) {

    public Section {
      require(code != null && !code.isBlank(), "section thiếu code");
      String at = "section " + code + ": ";
      require(shape != null, at + "thiếu shape");
      require(rows >= 1 && rows <= MAX_ROWS, at + "rows phải từ 1 đến " + MAX_ROWS);
      require(
          seatsPerRow >= 1 && seatsPerRow <= MAX_SEATS_PER_ROW,
          at + "seatsPerRow phải từ 1 đến " + MAX_SEATS_PER_ROW);
      requirePositive(firstRowZ, at + "firstRowZ");
      requireAtLeast(rowDepth, MIN_ROW_DEPTH, at + "rowDepth");
      requireFinite(riserHeight, at + "riserHeight");
      require(riserHeight >= 0, at + "riserHeight không được âm");
      requireAtLeast(seatSpacing, MIN_SEAT_SPACING, at + "seatSpacing");
      requirePositive(aisleWidth, at + "aisleWidth");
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
      throw new IllegalArgumentException("Cấu hình khán phòng sai: " + message);
    }
  }
}
