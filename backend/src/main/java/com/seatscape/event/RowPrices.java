package com.seatscape.event;

import com.seatscape.event.EventFile.Price;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/** Đổi bảng giá ghi trong file thành giá của từng hàng ghế. */
final class RowPrices {

  private RowPrices() {}

  record SeatRow(String section, String row) {}

  record RowPrice(String section, String row, long price) {}

  /** Hàng nào cũng phải có đúng một giá, và giá nào cũng phải dùng được cho ít nhất một hàng. */
  static List<RowPrice> resolve(List<SeatRow> rows, List<Price> prices) {
    Map<String, Long> bySection = new HashMap<>();
    Map<SeatRow, Long> byRow = new HashMap<>();
    for (Price price : prices) {
      if (price.rows().isEmpty()) {
        requireFirst(bySection.put(price.section(), price.price()), "khu " + price.section());
      }
      for (String row : price.rows()) {
        SeatRow key = new SeatRow(price.section(), row);
        requireFirst(byRow.put(key, price.price()), describe(key));
      }
    }

    Set<String> unknownSections = new HashSet<>(bySection.keySet());
    Set<SeatRow> unknownRows = new HashSet<>(byRow.keySet());
    List<RowPrice> resolved = new ArrayList<>();
    for (SeatRow row : rows) {
      unknownSections.remove(row.section());
      unknownRows.remove(row);
      Long price = byRow.getOrDefault(row, bySection.get(row.section()));
      if (price == null) throw new IllegalArgumentException(describe(row) + " chưa có giá");
      resolved.add(new RowPrice(row.section(), row.row(), price));
    }
    for (String section : unknownSections) {
      throw new IllegalArgumentException(
          "có giá cho khu " + section + " nhưng phòng không có khu đó");
    }
    for (SeatRow row : unknownRows) {
      throw new IllegalArgumentException("có giá cho " + describe(row) + " nhưng phòng không có");
    }
    return resolved;
  }

  /**
   * Giá của một suất đã lưu, sau khi phòng có thể đã đổi. Khác với {@link #resolve}, ở đây không ai
   * ngồi sửa bảng giá, nên khu đã bỏ thì bỏ qua, còn khu mới thì theo giá của sân. Sân cũng không
   * có giá thì lấy giá cao nhất của suất, để không bán hớ.
   *
   * @param own giá đặt riêng cho suất, rỗng thì theo giá của sân
   */
  static List<RowPrice> follow(List<SeatRow> rows, List<Price> own, List<Price> planPrices) {
    if (own.isEmpty()) return resolve(rows, planPrices);
    long highest = own.stream().mapToLong(Price::price).max().getAsLong();
    return rows.stream()
        .map(row ->
            new RowPrice(
                row.section(),
                row.row(),
                own.stream()
                    .filter(price ->
                        price.section().equals(row.section()) && price.rows().contains(row.row()))
                    .findFirst()
                    .or(() -> wholeSection(own, row.section()))
                    .or(() -> wholeSection(planPrices, row.section()))
                    .map(Price::price)
                    .orElse(highest)))
        .toList();
  }

  private static Optional<Price> wholeSection(List<Price> prices, String section) {
    return prices.stream()
        .filter(price -> price.section().equals(section) && price.rows().isEmpty())
        .findFirst();
  }

  /**
   * Ngược với {@link #resolve}: gộp giá từng hàng thành bảng giá gọn. Giá có nhiều hàng nhất là giá
   * chung của khu.
   */
  static List<Price> summarize(List<RowPrice> rows) {
    Map<String, Map<Long, List<String>>> sections = new LinkedHashMap<>();
    for (RowPrice row : rows) {
      sections
          .computeIfAbsent(row.section(), section -> new LinkedHashMap<>())
          .computeIfAbsent(row.price(), price -> new ArrayList<>())
          .add(row.row());
    }
    List<Price> prices = new ArrayList<>();
    sections.forEach((section, byPrice) -> {
      int most = byPrice.values().stream().mapToInt(List::size).max().getAsInt();
      long common =
          byPrice.entrySet().stream()
              .filter(entry -> entry.getValue().size() == most)
              .findFirst()
              .orElseThrow()
              .getKey();
      prices.add(new Price(section, List.of(), common));
      byPrice.forEach((price, labels) -> {
        if (price != common) prices.add(new Price(section, labels, price));
      });
    });
    return prices;
  }

  private static void requireFirst(Long previous, String what) {
    if (previous != null) throw new IllegalArgumentException(what + " có hai giá");
  }

  private static String describe(SeatRow row) {
    return "khu %s hàng %s".formatted(row.section(), row.row());
  }
}
