package com.seatscape.advisor;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;

/** Liệt kê các nhóm ghế có thể gợi ý từ những ghế còn trống. Chưa xét tới tổng tiền. */
final class SeatGroups {

  private SeatGroups() {}

  /** Các mạch ghế trống liền nhau. Lối đi hay ghế đã có người thì cắt mạch. */
  static List<List<OfferedSeat>> runs(List<OfferedSeat> free) {
    List<List<OfferedSeat>> runs = new ArrayList<>();
    for (OfferedSeat seat : free) {
      if (runs.isEmpty() || !seat.isRightAfter(runs.getLast().getLast())) {
        runs.add(new ArrayList<>());
      }
      runs.getLast().add(seat);
    }
    return runs;
  }

  /** Mọi nhóm {@code size} ghế ngồi liền một mạch. */
  static Stream<List<OfferedSeat>> together(List<OfferedSeat> free, int size) {
    return runs(free).stream()
        .flatMap(run ->
            Stream.iterate(0, start -> start + size <= run.size(), start -> start + 1)
                .map(start -> run.subList(start, start + size)));
  }

  /**
   * Các nhóm được phép ngồi tách nhưng vẫn quây lại gần nhau: lấy từng ghế làm gốc, rồi thêm những
   * ghế gần nó nhất. Làm vậy với từng mức giá, để có cả nhóm toàn ghế rẻ lẫn nhóm có ghế đắt.
   */
  static Stream<List<OfferedSeat>> nearby(List<OfferedSeat> free, int size) {
    Set<List<OfferedSeat>> groups = new HashSet<>();
    free.stream()
        .mapToLong(OfferedSeat::price)
        .distinct()
        .forEach(highestPrice -> {
          List<OfferedSeat> pool =
              free.stream().filter(seat -> seat.price() <= highestPrice).toList();
          if (pool.size() < size) return;
          for (OfferedSeat anchor : pool) groups.add(nearest(anchor, pool, size));
        });
    return groups.stream();
  }

  /** Kết quả giữ thứ tự ghế trong phòng. Xa bằng nhau thì lấy ghế đứng trước. */
  private static List<OfferedSeat> nearest(OfferedSeat anchor, List<OfferedSeat> pool, int size) {
    int[] nearest = new int[size];
    double[] distances = new double[size];
    int found = 0;
    for (int i = 0; i < pool.size(); i++) {
      double distance = pool.get(i).squaredDistanceTo(anchor);
      if (found == size && distance >= distances[size - 1]) continue;
      int place = found < size ? found++ : size - 1;
      while (place > 0 && distances[place - 1] > distance) {
        distances[place] = distances[place - 1];
        nearest[place] = nearest[place - 1];
        place--;
      }
      distances[place] = distance;
      nearest[place] = i;
    }
    return Arrays.stream(nearest).sorted().mapToObj(pool::get).toList();
  }

  /** Các ghế rẻ nhất phòng, ngồi đâu cũng được. Không nhóm nào có tổng tiền thấp hơn. */
  static List<OfferedSeat> cheapest(List<OfferedSeat> free, int size) {
    List<OfferedSeat> picked =
        free.stream()
            .sorted(
                Comparator.comparingLong(OfferedSeat::price)
                    .thenComparing(OfferedSeat::score, Comparator.reverseOrder()))
            .limit(size)
            .toList();
    return free.stream().filter(picked::contains).toList();
  }
}
