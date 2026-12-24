package com.seatscape.venue;

import com.seatscape.venue.LayoutConfig.Section;
import com.seatscape.venue.LayoutConfig.Stage;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Phần của khán phòng mà ban tổ chức tự chỉnh được: các khu ghế và giá vé của từng khu.
 *
 * @param prices đồng Việt Nam, theo mã khu
 */
public record SeatingPlan(List<Section> sections, Map<String, Long> prices) {

  static final int MAX_SECTIONS = 12;

  /** Phòng lớn nhất đã đo độ mượt có hơn hai nghìn ghế. */
  static final int MAX_SEATS = 3000;

  /** Tên khu còn phải vừa trên sơ đồ và trên vé. */
  static final int MAX_NAME_LENGTH = 24;

  public static final long MAX_PRICE = 100_000_000;

  /** Từ sân khấu tới ghế gần nhất, chừa chỗ cho rào chắn và loa (mét). */
  static final double STAGE_CLEARANCE = 2;

  /**
   * Ghế gấp sâu khoảng 0,51 m, nên hàng cách hàng chừng này (mét) thì còn khe khoảng 0,44 m để bước
   * vào. Mức nhắc 28 và 14 ghế một dãy chỉ đúng khi khe từ 0,4 m trở lên.
   */
  static final double MIN_OUTDOOR_ROW_DEPTH = 0.95;

  /** Theo Guide to Safety at Sports Grounds (bản 5, 2008), mục 12.9 (mét). */
  static final double MIN_OUTDOOR_AISLE_WIDTH = 1.1;

  /** Ghế xa giữa mép trước sân khấu hơn mức này thì gần như không thấy gì (mét). */
  static final double MAX_DISTANCE = 100;

  public SeatingPlan {
    if (sections == null || prices == null) {
      throw new IllegalArgumentException("Thiếu danh sách khu hoặc giá vé");
    }
    sections = List.copyOf(sections);
    prices = Map.copyOf(prices);
    // Trùng tên khu thì LayoutConfig báo.
    if (!prices.keySet().equals(sections.stream().map(Section::code).collect(Collectors.toSet()))) {
      throw new IllegalArgumentException("Mỗi khu phải có đúng một giá vé");
    }
    if (prices.values().stream().anyMatch(price -> price < 0 || price > MAX_PRICE)) {
      throw new IllegalArgumentException(
          "Giá vé phải từ 0 đến %,d đồng".formatted(MAX_PRICE).replace(',', '.'));
    }
  }

  /**
   * Đặt các khu này vào sân, giữ nguyên sân khấu.
   *
   * @throws IllegalArgumentException nếu không kê được như vậy
   */
  LayoutConfig applyTo(LayoutConfig layout) {
    require(sections.size() <= MAX_SECTIONS, "Tối đa %d khu".formatted(MAX_SECTIONS));
    for (Section section : sections) {
      require(
          section.code().equals(section.code().strip())
              && section.code().length() <= MAX_NAME_LENGTH,
          "Tên khu dài tối đa %d ký tự và không có dấu cách ở hai đầu".formatted(MAX_NAME_LENGTH));
      require(
          section.seatType() == SeatType.FOLDING || !layout.outdoor(),
          "Sân ngoài trời chỉ dùng ghế gấp");
      require(
          section.rowDepth() >= MIN_OUTDOOR_ROW_DEPTH || !layout.outdoor(),
          "%s: hàng phải cách hàng ít nhất 0,95 m để còn lối bước vào".formatted(section.code()));
      require(
          section.aisleWidth() >= MIN_OUTDOOR_AISLE_WIDTH || !layout.outdoor(),
          "%s: lối đi phải rộng ít nhất 1,1 m".formatted(section.code()));
    }
    LayoutConfig changed =
        new LayoutConfig(
            layout.version(),
            layout.type(),
            layout.outdoor(),
            layout.eyeHeight(),
            layout.focus(),
            layout.stage(),
            sections);
    List<SeatPosition> seats = LayoutGenerator.seats(changed);
    require(
        seats.size() <= MAX_SEATS,
        "Sơ đồ có %d ghế, tối đa là %d".formatted(seats.size(), MAX_SEATS));
    for (SeatPosition seat : seats) {
      require(
          Math.hypot(seat.x(), seat.z()) <= MAX_DISTANCE,
          "%s có ghế cách sân khấu hơn %.0f m".formatted(seat.section(), MAX_DISTANCE));
      require(
          layout.stage() == null || distanceTo(layout.stage(), seat) >= STAGE_CLEARANCE,
          "%s có ghế cách sân khấu chưa tới %.0f m".formatted(seat.section(), STAGE_CLEARANCE));
    }
    LayoutGenerator.requireNoOverlap(changed);
    return changed;
  }

  /** Ghế luôn ở phía trước hoặc ngang mép trước sân khấu, tức là z từ 0 trở lên. */
  private static double distanceTo(Stage stage, SeatPosition seat) {
    return Math.hypot(Math.max(0, Math.abs(seat.x()) - stage.width() / 2), seat.z());
  }

  private static void require(boolean condition, String message) {
    if (!condition) throw new IllegalArgumentException(message);
  }
}
