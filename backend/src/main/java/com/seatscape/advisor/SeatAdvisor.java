package com.seatscape.advisor;

import com.seatscape.advisor.SeatAdvice.Blocker;
import com.seatscape.advisor.SeatAdvice.Option;
import com.seatscape.advisor.SeatAdvice.Problem;
import com.seatscape.advisor.SeatAdvice.Reason;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.BiPredicate;
import java.util.function.ToDoubleFunction;
import java.util.stream.Stream;

/** Chọn ghế theo bộ lọc. Chỉ tính toán, không đọc gì bên ngoài và không dùng AI. */
final class SeatAdvisor {

  private static final int MAX_OPTIONS = 3;

  /**
   * Rẻ hơn lựa chọn đẹp nhất 1% thì bù được chừng này điểm. Ví dụ rẻ hơn một nửa thì được phép kém
   * 12,5 điểm mà vẫn đáng tiền ngang nhau.
   */
  private static final double POINTS_PER_PERCENT_SAVED = 0.25;

  /**
   * Ngồi liền trước, ngồi tách sau, dù nhóm tách có hợp ý hơn: người dùng cho phép tách chứ không
   * đòi tách. Rồi tới hợp ý hơn, rẻ hơn, và ghế đứng trước để kết quả không đổi mỗi lần hỏi.
   */
  private static final Comparator<SeatGroup> BEST_FIRST =
      Comparator.comparing(SeatGroup::isTogether, Comparator.reverseOrder())
          .thenComparing(SeatGroup::fit, Comparator.reverseOrder())
          .thenComparingLong(SeatGroup::total)
          .thenComparingLong(group -> group.seats().getFirst().id());

  private final List<OfferedSeat> free;
  private final SeatWishes wishes;
  private final SeatFit fit;

  private SeatAdvisor(List<OfferedSeat> seats, Set<Long> taken, SeatWishes wishes) {
    this.free = seats.stream().filter(seat -> !taken.contains(seat.id())).toList();
    this.wishes = wishes;
    this.fit = new SeatFit(seats, wishes);
  }

  /**
   * @param seats mọi ghế của suất, từng hàng một, trong hàng thì theo số ghế
   * @param taken các ghế không còn trống
   */
  static SeatAdvice advise(List<OfferedSeat> seats, Set<Long> taken, SeatWishes wishes) {
    return new SeatAdvisor(seats, taken, wishes).advise();
  }

  private SeatAdvice advise() {
    // Đi một mình thì ghế nào cũng là "liền nhau", khỏi tìm thêm nhóm ngồi tách.
    List<SeatGroup> groups = groups(wishes.mustSitTogether() || wishes.partySize() == 1);
    List<SeatGroup> affordable =
        groups.stream().filter(wishes::affords).sorted(BEST_FIRST).toList();
    return affordable.isEmpty()
        ? new SeatAdvice(List.of(), problem(groups))
        : new SeatAdvice(pick(affordable), null);
  }

  private List<SeatGroup> groups(boolean together) {
    int size = wishes.partySize();
    if (free.size() < size) return List.of();
    Stream<List<OfferedSeat>> groups = SeatGroups.together(free, size);
    if (!together) {
      groups =
          Stream.of(
                  groups, SeatGroups.nearby(free, size), Stream.of(SeatGroups.cheapest(free, size)))
              .flatMap(some -> some)
              .distinct();
    }
    return groups.map(seats -> new SeatGroup(seats, fit.of(seats))).toList();
  }

  /**
   * Còn nhóm ngồi liền thì chỉ đưa nhóm tách khi nó rẻ hơn mọi nhóm liền, hoặc khi không đủ nhóm
   * liền khác để gợi ý thêm.
   *
   * @param groups các nhóm đủ tiền mua, xếp theo {@link #BEST_FIRST}
   */
  private static List<Option> pick(List<SeatGroup> groups) {
    SeatGroup best = groups.getFirst();
    List<SeatGroup> preferred =
        groups.stream().filter(group -> group.isTogether() == best.isTogether()).toList();
    ToDoubleFunction<SeatGroup> value =
        group -> {
          double percentSaved = 100 * (1 - (double) group.total() / Math.max(1, best.total()));
          double points = group.fit() + POINTS_PER_PERCENT_SAVED * percentSaved;
          // Bỏ sai số của số thực, để hai nhóm ngang nhau ra đúng bằng nhau.
          return Math.round(points * 1000) / 1000.0;
        };

    Map<Reason, SeatGroup> winners = new EnumMap<>(Reason.class);
    winners.put(Reason.BEST_VIEW, best);
    winners.put(Reason.BEST_VALUE, highest(preferred, value, winners.values()));
    boolean splittingIsCheaper = lowestTotal(groups) < lowestTotal(preferred);
    winners.put(
        Reason.CHEAPEST,
        highest(
            splittingIsCheaper ? groups : preferred, group -> -group.total(), winners.values()));

    Map<SeatGroup, List<Reason>> picked = new LinkedHashMap<>();
    winners.forEach((reason, group) ->
        picked.merge(
            group,
            List.of(reason),
            (some, more) -> Stream.concat(some.stream(), more.stream()).toList()));
    // Có nhóm đứng đầu hai mặt thì còn dư chỗ. Thêm nhóm hợp ý kế tiếp, ưu tiên ở hàng khác.
    addAlternatives(picked, groups, SeatGroup::sharesRow);
    addAlternatives(picked, groups, SeatGroup::overlaps);
    return picked.entrySet().stream()
        .map(entry -> option(entry.getValue(), entry.getKey()))
        .toList();
  }

  private static long lowestTotal(List<SeatGroup> groups) {
    return groups.stream().mapToLong(SeatGroup::total).min().orElseThrow();
  }

  private static void addAlternatives(
      Map<SeatGroup, List<Reason>> picked,
      List<SeatGroup> groups,
      BiPredicate<SeatGroup, SeatGroup> isTooAlike) {
    for (SeatGroup group : groups) {
      if (picked.size() == MAX_OPTIONS) return;
      if (picked.keySet().stream().noneMatch(other -> isTooAlike.test(group, other))) {
        picked.put(group, List.of(Reason.ALTERNATIVE));
      }
    }
  }

  /**
   * Nhóm có số cao nhất, bằng nhau thì hợp ý hơn. Trùng vài ghế với nhóm đã chọn thì đổi sang nhóm
   * khác cũng cao bằng vậy, nếu có, để người dùng có những chỗ thật sự khác nhau.
   */
  private static SeatGroup highest(
      List<SeatGroup> groups, ToDoubleFunction<SeatGroup> number, Collection<SeatGroup> picked) {
    double top = groups.stream().mapToDouble(number).max().orElseThrow();
    List<SeatGroup> winners =
        groups.stream().filter(group -> number.applyAsDouble(group) == top).toList();
    SeatGroup first = winners.getFirst();
    if (picked.contains(first)) return first;
    return winners.stream()
        .filter(group -> picked.stream().noneMatch(group::overlaps))
        .findFirst()
        .orElse(first);
  }

  private static Option option(List<Reason> reasons, SeatGroup group) {
    var scores = group.seats().stream().mapToInt(OfferedSeat::score).summaryStatistics();
    return new Option(
        reasons,
        group.seatIds(),
        group.total(),
        group.isTogether(),
        (int) Math.round(scores.getAverage()),
        scores.getMin());
  }

  /**
   * @param groups các nhóm tìm được khi chưa xét ngân sách
   */
  private Problem problem(List<SeatGroup> groups) {
    int longestRun = SeatGroups.runs(free).stream().mapToInt(List::size).max().orElse(0);
    if (free.size() < wishes.partySize()) {
      return new Problem(Blocker.NOT_ENOUGH_SEATS, free.size(), longestRun, null, false);
    }
    // Nhóm rẻ nhất mà còn không đủ tiền thì ngồi tách kiểu nào cũng không đủ.
    List<OfferedSeat> cheapest = SeatGroups.cheapest(free, wishes.partySize());
    boolean splitHelps =
        wishes.mustSitTogether() && wishes.affords(new SeatGroup(cheapest, fit.of(cheapest)));
    if (groups.isEmpty()) {
      return new Problem(Blocker.NOT_TOGETHER, free.size(), longestRun, null, splitHelps);
    }
    long budgetNeeded = groups.stream().mapToLong(wishes::costOf).min().orElseThrow();
    return new Problem(Blocker.BUDGET, free.size(), longestRun, budgetNeeded, splitHelps);
  }
}
