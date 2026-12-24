package com.seatscape.advisor;

import static com.seatscape.advisor.DistancePreference.ANY;
import static com.seatscape.advisor.DistancePreference.FAR;
import static com.seatscape.advisor.DistancePreference.MEDIUM;
import static com.seatscape.advisor.DistancePreference.NEAR;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.assertj.core.api.Assertions.within;

import com.seatscape.advisor.SeatAdvice.Blocker;
import com.seatscape.advisor.SeatAdvice.Option;
import com.seatscape.advisor.SeatAdvice.Reason;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Random;
import java.util.Set;
import java.util.function.ToDoubleFunction;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/**
 * Phòng thử: mỗi hàng ba đoạn 3, 4, 3 ghế, cách nhau bằng lối đi. Ghế thứ n của hàng đầu có id n,
 * hàng kế tiếp là 100 + n, cứ thế.
 */
class SeatAdvisorTest {

  private static final int PER_ROW = 10;

  @Test
  void neverPutsAnAisleInsideAGroup() {
    List<OfferedSeat> room = room(row(80, 100_000));

    SeatAdvice advice = advise(room, Set.of(), together(4));

    // Chỉ có đúng một đoạn đủ bốn ghế.
    assertThat(advice.options())
        .singleElement()
        .satisfies(option -> {
          assertThat(option.seatIds()).containsExactly(4L, 5L, 6L, 7L);
          assertThat(option.together()).isTrue();
        });
  }

  @Test
  void aTakenSeatSplitsARun() {
    List<OfferedSeat> room = room(row(80, 100_000));

    SeatAdvice advice = advise(room, Set.of(5L), together(3));

    assertThat(advice.options())
        .extracting(Option::seatIds)
        .containsExactlyInAnyOrder(List.of(1L, 2L, 3L), List.of(8L, 9L, 10L));
  }

  @Test
  void offersTheBestViewTheBestValueAndTheCheapest() {
    List<OfferedSeat> room = room(row(95, 200_000), row(90, 120_000), row(50, 60_000));

    SeatAdvice advice = advise(room, Set.of(), together(4));

    assertThat(advice.options())
        .extracting(Option::reasons, Option::total)
        .containsExactly(
            tuple(List.of(Reason.BEST_VIEW), 800_000L),
            tuple(List.of(Reason.BEST_VALUE), 480_000L),
            tuple(List.of(Reason.CHEAPEST), 240_000L));
  }

  /** Rẻ hơn 40% bù được 10 điểm: 90 + 10 thắng 95, còn 80 + 10 thì thua. */
  @Test
  void bestValueWeighsPointsAgainstMoneySaved() {
    assertThat(bestValueTotal(90)).isEqualTo(480_000);
    assertThat(bestValueTotal(80)).isEqualTo(800_000);
  }

  private static long bestValueTotal(int scoreOfTheCheaperRow) {
    List<OfferedSeat> room = room(row(95, 200_000), row(scoreOfTheCheaperRow, 120_000));
    return advise(room, Set.of(), together(4)).options().stream()
        .filter(option -> option.reasons().contains(Reason.BEST_VALUE))
        .findFirst()
        .orElseThrow()
        .total();
  }

  @Test
  void oneGroupCanWinEverythingAndOthersAreOnlyAlternatives() {
    List<OfferedSeat> room = room(row(90, 100_000), row(80, 100_000), row(70, 100_000));

    List<Option> options = advise(room, Set.of(), together(4)).options();

    assertThat(options)
        .extracting(Option::reasons)
        .containsExactly(
            List.of(Reason.BEST_VIEW, Reason.BEST_VALUE, Reason.CHEAPEST),
            List.of(Reason.ALTERNATIVE),
            List.of(Reason.ALTERNATIVE));
    assertThat(options)
        .extracting(option -> seat(room, option.seatIds().getFirst()).row())
        .containsExactly("A", "B", "C");
  }

  /** Nhóm có một ghế rất tệ thua nhóm đều nhau, dù trung bình cao hơn. */
  @Test
  void oneBadSeatDragsTheWholeGroupDown() {
    int[] uneven = {0, 0, 0, 100, 100, 100, 40, 0, 0, 0};
    int[] even = {0, 0, 0, 80, 80, 80, 80, 0, 0, 0};
    List<OfferedSeat> room = room(row(uneven, 100_000), row(even, 100_000));

    Option best = advise(room, Set.of(), together(4)).options().getFirst();

    assertThat(best.seatIds()).containsExactly(104L, 105L, 106L, 107L);
    assertThat(best.averageScore()).isEqualTo(80);
    assertThat(best.lowestScore()).isEqualTo(80);
  }

  @Test
  void budgetIsForTheGroupOrForEachTicket() {
    List<OfferedSeat> room = room(row(95, 200_000), row(60, 100_000));

    assertThat(totals(advise(room, Set.of(), budget(2, 200_000, BudgetScope.TOTAL))))
        .containsOnly(200_000L);
    assertThat(totals(advise(room, Set.of(), budget(2, 200_000, BudgetScope.PER_TICKET))))
        .contains(400_000L);
    // Đúng bằng ngân sách thì được, thiếu một đồng thì không.
    assertThat(advise(room, Set.of(), budget(2, 199_999, BudgetScope.TOTAL)).options()).isEmpty();
  }

  @Test
  void distancePreferencePicksTheRow() {
    List<OfferedSeat> room = room(row(80, 1), row(80, 1), row(80, 1), row(80, 1), row(80, 1));

    assertThat(bestRow(room, NEAR)).isEqualTo("A");
    assertThat(bestRow(room, MEDIUM)).isEqualTo("C");
    assertThat(bestRow(room, FAR)).isEqualTo("E");
  }

  private static String bestRow(List<OfferedSeat> room, DistancePreference distance) {
    var wishes = new SeatWishes(2, null, null, true, distance, Set.of());
    long first = advise(room, Set.of(), wishes).options().getFirst().seatIds().getFirst();
    return seat(room, first).row();
  }

  @Test
  void eachPriorityLooksAtItsOwnCriterion() {
    List<OfferedSeat> room =
        List.of(single(1, "A", 100, 0, 0), single(2, "B", 0, 100, 0), single(3, "C", 0, 0, 100));

    assertThat(bestSeatFor(room, Priority.CENTER)).isEqualTo(1);
    assertThat(bestSeatFor(room, Priority.EASY_ON_NECK)).isEqualTo(2);
    assertThat(bestSeatFor(room, Priority.CLEAR_VIEW)).isEqualTo(3);
  }

  private static long bestSeatFor(List<OfferedSeat> room, Priority priority) {
    var wishes = new SeatWishes(1, null, null, true, ANY, Set.of(priority));
    return advise(room, Set.of(), wishes).options().getFirst().seatIds().getFirst();
  }

  /** Điểm ghế coi ngước nhẹ và nhìn xuống nhẹ là như nhau, còn ai nêu "khỏi ngước cổ" thì không. */
  @Test
  void whoeverMindsTheirNeckGetsASeatThatDoesNotLookUp() {
    List<OfferedSeat> room = List.of(tilted(1, "A", 10, 60), tilted(2, "B", -10, 50));

    assertThat(advise(room, Set.of(), together(1)).options().getFirst().seatIds())
        .containsExactly(1L);
    assertThat(bestSeatFor(room, Priority.EASY_ON_NECK)).isEqualTo(2);
  }

  private static OfferedSeat tilted(long id, String row, double elevation, int score) {
    return new OfferedSeat(id, "MAIN", row, 1, 1, 0, 0, id, 1, id, elevation, score, 100, 100, 100);
  }

  /** Hai ghế 100 điểm nằm hai bên lối đi, còn ghế liền nhau chỉ được 60. */
  @Test
  void maySplitButStillGetsSeatsTogetherWhenThereAreAny() {
    int[] scores = {0, 60, 100, 100, 60, 0, 0, 0, 0, 0};
    List<OfferedSeat> room = room(row(scores, 100_000));

    List<Option> options = advise(room, Set.of(), split(2)).options();

    assertThat(options).allMatch(Option::together);
    assertThat(options.getFirst().reasons())
        .contains(Reason.BEST_VIEW, Reason.BEST_VALUE, Reason.CHEAPEST);

    // Hết ghế liền nhau thì mới tới lượt nhóm tách.
    Option apart = advise(room, Set.of(2L, 5L, 7L, 9L), split(2)).options().getFirst();
    assertThat(apart.seatIds()).containsExactly(3L, 4L);
    assertThat(apart.together()).isFalse();
  }

  @Test
  void splittingIsStillOfferedWhenItIsCheaper() {
    long[] prices = {200, 200, 100, 100, 200, 200, 200, 200, 200, 200};
    List<OfferedSeat> room = room(row(80, prices));

    List<Option> options = advise(room, Set.of(), split(2)).options();

    assertThat(options.getFirst().together()).isTrue();
    assertThat(options)
        .filteredOn(option -> option.reasons().contains(Reason.CHEAPEST))
        .singleElement()
        .satisfies(option -> {
          assertThat(option.seatIds()).containsExactly(3L, 4L);
          assertThat(option.total()).isEqualTo(200);
          assertThat(option.together()).isFalse();
        });
  }

  @Test
  void aGroupThatMaySplitStaysCloseTogether() {
    List<OfferedSeat> room = room(row(80, 100_000), row(80, 100_000));

    SeatAdvice advice = advise(room, Set.of(), split(5));

    assertThat(advice.options())
        .isNotEmpty()
        .allSatisfy(option -> {
          assertThat(option.together()).isFalse();
          List<OfferedSeat> seats = seats(room, option);
          for (OfferedSeat a : seats) {
            for (OfferedSeat b : seats) assertThat(a.squaredDistanceTo(b)).isLessThan(5 * 5);
          }
        });
  }

  @Test
  void saysWhenTooFewSeatsAreLeft() {
    List<OfferedSeat> room = room(row(80, 100_000));

    var problem = advise(room, Set.of(1L, 2L, 3L, 4L, 5L, 6L, 7L), together(4)).problem();

    assertThat(problem.blocker()).isEqualTo(Blocker.NOT_ENOUGH_SEATS);
    assertThat(problem.freeSeats()).isEqualTo(3);
    assertThat(problem.splitHelps()).isFalse();
  }

  @Test
  void saysHowManySeatsAreStillTogether() {
    List<OfferedSeat> room = room(row(80, 100_000));

    var problem = advise(room, Set.of(), together(5)).problem();

    assertThat(problem.blocker()).isEqualTo(Blocker.NOT_TOGETHER);
    assertThat(problem.longestRun()).isEqualTo(4);
    assertThat(problem.splitHelps()).isTrue();
  }

  @Test
  void theSuggestedBudgetIsTheSmallestThatWorks() {
    List<OfferedSeat> room = room(row(95, 200_000), row(60, 110_000));

    for (BudgetScope scope : List.of(BudgetScope.TOTAL, BudgetScope.PER_TICKET)) {
      var problem = advise(room, Set.of(), budget(3, 50_000, scope)).problem();
      assertThat(problem.blocker()).isEqualTo(Blocker.BUDGET);
      long needed = problem.budgetNeeded();
      assertThat(needed).isEqualTo(scope == BudgetScope.TOTAL ? 330_000 : 110_000);
      assertThat(advise(room, Set.of(), budget(3, needed, scope)).options()).isNotEmpty();
      assertThat(advise(room, Set.of(), budget(3, needed - 1, scope)).options()).isEmpty();
    }
  }

  /** Ghế rẻ còn rải rác khắp phòng: không nhóm nào quây gần nhau mà đủ rẻ, nhưng vẫn có ghế. */
  @Test
  void findsScatteredCheapSeatsWhenTheGroupMaySplit() {
    long[] prices = {10, 99, 99, 99, 99, 99, 99, 99, 99, 10};
    List<OfferedSeat> room = room(row(80, prices), row(80, 99));

    SeatAdvice advice =
        advise(room, Set.of(), new SeatWishes(3, 119L, BudgetScope.TOTAL, false, ANY, Set.of()));

    assertThat(totals(advice)).contains(119L);
    assertThat(advise(room, Set.of(), budget(3, 119, BudgetScope.TOTAL)).problem().splitHelps())
        .isTrue();
  }

  /** Phòng và yêu cầu ngẫu nhiên, so với cách tìm chậm mà chắc: thử mọi nhóm ghế. */
  @Test
  void keepsEveryPromiseInRandomRooms() {
    var random = new Random(9);
    for (int round = 0; round < 3000; round++) {
      List<OfferedSeat> room = room(randomRow(random), randomRow(random), randomRow(random));
      Set<Long> taken =
          room.stream()
              .map(OfferedSeat::id)
              .filter(id -> random.nextInt(100) < 45)
              .collect(Collectors.toSet());
      boolean together = random.nextBoolean();
      int size = 1 + random.nextInt(4);
      var scope = random.nextBoolean() ? BudgetScope.TOTAL : BudgetScope.PER_TICKET;
      long budget = (scope == BudgetScope.TOTAL ? size : 1) * (40L + random.nextInt(60));
      var wishes = new SeatWishes(size, budget, scope, together, ANY, Set.of());

      SeatAdvice advice = advise(room, taken, wishes);

      List<List<OfferedSeat>> possible = everyGroup(room, taken, wishes);
      assertThat(advice.options().isEmpty()).isEqualTo(possible.isEmpty());
      assertThat(advice.problem() == null).isEqualTo(!possible.isEmpty());
      assertThat(advice.options()).hasSizeLessThanOrEqualTo(3);
      for (Option option : advice.options()) {
        List<OfferedSeat> seats = option.seatIds().stream().map(id -> seat(room, id)).toList();
        assertThat(possible).contains(seats);
        assertThat(option.total()).isEqualTo(total(seats));
        if (option.reasons().contains(Reason.CHEAPEST)) {
          assertThat(option.total())
              .isEqualTo(possible.stream().mapToLong(SeatAdvisorTest::total).min().orElseThrow());
        }
      }
      if (!possible.isEmpty()) {
        assertThat(advice.options().stream().flatMap(option -> option.reasons().stream()))
            .contains(Reason.BEST_VIEW, Reason.BEST_VALUE, Reason.CHEAPEST);
      }
      List<List<OfferedSeat>> unbroken =
          possible.stream().filter(seats -> new SeatGroup(seats, 0).isTogether()).toList();
      if (!unbroken.isEmpty()) checkBestOfAll(room, advice, unbroken, wishes);
    }
  }

  /**
   * Còn nhóm liền nhau thì đẹp nhất và đáng tiền nhất phải đúng là nhất trong các nhóm đó, kể cả
   * khi được ngồi tách.
   */
  private static void checkBestOfAll(
      List<OfferedSeat> room,
      SeatAdvice advice,
      List<List<OfferedSeat>> possible,
      SeatWishes wishes) {
    var fit = new SeatFit(room, wishes);
    List<OfferedSeat> best = seats(room, optionFor(advice, Reason.BEST_VIEW));
    assertThat(fit.of(best)).isEqualTo(possible.stream().mapToDouble(fit::of).max().orElseThrow());

    // Rẻ hơn 4% thì bù được 1 điểm.
    ToDoubleFunction<List<OfferedSeat>> value =
        group -> fit.of(group) + 25 - 25.0 * total(group) / total(best);
    assertThat(value.applyAsDouble(seats(room, optionFor(advice, Reason.BEST_VALUE))))
        .isCloseTo(possible.stream().mapToDouble(value).max().orElseThrow(), within(0.001));
  }

  private static Option optionFor(SeatAdvice advice, Reason reason) {
    return advice.options().stream()
        .filter(option -> option.reasons().contains(reason))
        .findFirst()
        .orElseThrow();
  }

  private static List<OfferedSeat> seats(List<OfferedSeat> room, Option option) {
    return option.seatIds().stream().map(id -> seat(room, id)).toList();
  }

  private static List<List<OfferedSeat>> everyGroup(
      List<OfferedSeat> room, Set<Long> taken, SeatWishes wishes) {
    List<List<OfferedSeat>> groups = new ArrayList<>();
    List<OfferedSeat> free = room.stream().filter(seat -> !taken.contains(seat.id())).toList();
    combine(free, 0, new ArrayList<>(), wishes, groups);
    return groups;
  }

  private static void combine(
      List<OfferedSeat> free,
      int from,
      List<OfferedSeat> chosen,
      SeatWishes wishes,
      List<List<OfferedSeat>> groups) {
    if (chosen.size() == wishes.partySize()) {
      long cost =
          wishes.budgetScope() == BudgetScope.TOTAL
              ? total(chosen)
              : chosen.stream().mapToLong(OfferedSeat::price).max().orElseThrow();
      if (cost <= wishes.budget()) groups.add(List.copyOf(chosen));
      return;
    }
    for (int i = from; i < free.size(); i++) {
      OfferedSeat next = free.get(i);
      if (wishes.mustSitTogether() && !chosen.isEmpty()) {
        OfferedSeat last = chosen.getLast();
        boolean adjacent =
            last.row().equals(next.row())
                && last.segment() == next.segment()
                && next.number() - last.number() == 1;
        if (!adjacent) continue;
      }
      chosen.add(next);
      combine(free, i + 1, chosen, wishes, groups);
      chosen.removeLast();
    }
  }

  private static long total(List<OfferedSeat> seats) {
    return seats.stream().mapToLong(OfferedSeat::price).sum();
  }

  private static SeatAdvice advise(List<OfferedSeat> room, Set<Long> taken, SeatWishes wishes) {
    return SeatAdvisor.advise(room, taken, wishes);
  }

  private static SeatWishes together(int size) {
    return new SeatWishes(size, null, null, true, ANY, Set.of());
  }

  private static SeatWishes split(int size) {
    return new SeatWishes(size, null, null, false, ANY, Set.of());
  }

  private static SeatWishes budget(int size, long budget, BudgetScope scope) {
    return new SeatWishes(size, budget, scope, true, ANY, Set.of());
  }

  private static List<Long> totals(SeatAdvice advice) {
    return advice.options().stream().map(Option::total).toList();
  }

  private static OfferedSeat seat(List<OfferedSeat> room, long id) {
    return room.stream().filter(seat -> seat.id() == id).findFirst().orElseThrow();
  }

  private record Row(int[] scores, long[] prices) {}

  private static Row row(int score, long price) {
    return row(score, repeat(price));
  }

  private static Row row(int score, long[] prices) {
    int[] scores = new int[PER_ROW];
    Arrays.fill(scores, score);
    return new Row(scores, prices);
  }

  private static Row row(int[] scores, long price) {
    return new Row(scores, repeat(price));
  }

  private static long[] repeat(long price) {
    long[] prices = new long[PER_ROW];
    Arrays.fill(prices, price);
    return prices;
  }

  private static Row randomRow(Random random) {
    return new Row(
        random.ints(PER_ROW, 0, 101).toArray(),
        random.longs(PER_ROW, 1, 5).map(price -> price * 25).toArray());
  }

  private static List<OfferedSeat> room(Row... rows) {
    List<OfferedSeat> seats = new ArrayList<>();
    for (int i = 0; i < rows.length; i++) {
      for (int number = 1; number <= PER_ROW; number++) {
        int segment = number <= 3 ? 1 : number <= 7 ? 2 : 3;
        int score = rows[i].scores()[number - 1];
        seats.add(
            new OfferedSeat(
                i * 100 + number,
                "MAIN",
                String.valueOf((char) ('A' + i)),
                number,
                segment,
                number * 0.6 + segment * 1.2,
                0,
                5 + i,
                rows[i].prices()[number - 1],
                5 + i,
                0,
                score,
                score,
                score,
                score));
      }
    }
    return seats;
  }

  private static OfferedSeat single(
      long id, String row, int offAxisScore, int elevationScore, int cValueScore) {
    return new OfferedSeat(
        id, "MAIN", row, 1, 1, 0, 0, id, 1, id, 0, 50, offAxisScore, elevationScore, cValueScore);
  }
}
