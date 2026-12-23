package com.seatscape.event;

import com.seatscape.event.EventFile.Price;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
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

  private static void requireFirst(Long previous, String what) {
    if (previous != null) throw new IllegalArgumentException(what + " có hai giá");
  }

  private static String describe(SeatRow row) {
    return "khu %s hàng %s".formatted(row.section(), row.row());
  }
}
