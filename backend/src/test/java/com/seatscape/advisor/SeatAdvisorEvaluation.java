package com.seatscape.advisor;

import com.seatscape.TestDatabase;
import com.seatscape.advisor.SeatAdvice.Reason;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.SplittableRandom;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.function.ToDoubleFunction;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import java.util.zip.GZIPOutputStream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * So gợi ý ghế của app với chọn ngẫu nhiên và chọn ghế rẻ nhất, rồi ghi kết quả vào docs. Phòng,
 * giá và điểm là của app thật, còn ghế nào đã bán thì do máy giả lập. Cách đo và giới hạn nằm trong
 * docs/danh-gia-goi-y.md, cách chạy nằm trong README. Không chạy cùng các test khác.
 */
@SpringBootTest
@Import(TestDatabase.class)
class SeatAdvisorEvaluation {

  /**
   * Seed đầu cho ra số liệu chính. Hai seed sau chỉ để xem số liệu có đổi nhiều không. Lần đo đầu
   * dùng 2026, 1 và 2. Thuật toán đã được sửa theo kết quả đó nên không dùng lại.
   */
  private static final List<Long> SEEDS = List.of(20261224L, 3L, 4L);

  private static final int ROOMS_PER_CASE = 10;
  private static final List<Integer> PERCENTS_TAKEN = List.of(10, 30, 50, 70, 90);
  private static final List<Integer> PARTY_SIZES = List.of(1, 2, 4, 6);
  private static final int WISH_PARTY_SIZE = 2;
  private static final int LARGEST_BUYER = 4;
  private static final int PLACES_COMPARED = 5;
  private static final Path DOCS = Path.of("..", "docs");

  private enum Place {
    CINEMA("cinema-01", "Trạm Cuối Trên Mây", "19:30", "Rạp Sao Đêm", 200),
    CONCERT("concert-01", "Đêm Nhạc Sóng Ngầm", "20:00", "Nhà hát Sóng Đêm", 90),
    OUTDOOR("outdoor-01", "Đêm Gió Bến Sông", "19:30", "Sân Bến Gió", 90);

    final String venue;
    final String event;
    final String time;
    final String label;

    /** Mức thấy rõ qua đầu hàng trước theo tài liệu: UNIC cho rạp phim, EN 13200-1 cho concert. */
    final int clearMm;

    Place(String venue, String event, String time, String label, int clearMm) {
      this.venue = venue;
      this.event = event;
      this.time = time;
      this.label = label;
      this.clearMm = clearMm;
    }
  }

  /** Người mua trước đã lấy chỗ nào. */
  private enum Crowd {
    SCATTERED("Bán rải đều"),
    CENTER_FIRST("Giữa phòng bán trước");

    final String label;

    Crowd(String label) {
      this.label = label;
    }
  }

  private enum Budget {
    NONE("Không giới hạn"),
    /** Mỗi vé trung bình bằng điểm giữa của giá thấp nhất và cao nhất. */
    MIDDLE("Vừa phải"),
    /** Vừa đủ cho cả nhóm ngồi ghế rẻ nhất. */
    LOWEST("Chỉ đủ ghế rẻ nhất");

    final String label;

    Budget(String label) {
      this.label = label;
    }

    Long of(List<OfferedSeat> seats, int partySize) {
      var prices = seats.stream().mapToLong(OfferedSeat::price).summaryStatistics();
      return switch (this) {
        case NONE -> null;
        case MIDDLE -> (prices.getMin() + prices.getMax()) / 2 * partySize;
        case LOWEST -> prices.getMin() * partySize;
      };
    }
  }

  private enum Wish {
    NONE("Không nêu gì", DistancePreference.ANY, Set.of()),
    NEAR("Ngồi gần", DistancePreference.NEAR, Set.of()),
    MEDIUM("Ngồi khoảng giữa", DistancePreference.MEDIUM, Set.of()),
    FAR("Ngồi xa", DistancePreference.FAR, Set.of()),
    CENTER("Gần trục giữa", DistancePreference.ANY, Set.of(Priority.CENTER)),
    CLEAR_VIEW("Ít bị che", DistancePreference.ANY, Set.of(Priority.CLEAR_VIEW)),
    EASY_ON_NECK("Đỡ mỏi cổ", DistancePreference.ANY, Set.of(Priority.EASY_ON_NECK));

    final String label;
    final DistancePreference distance;
    final Set<Priority> priorities;

    Wish(String label, DistancePreference distance, Set<Priority> priorities) {
      this.label = label;
      this.distance = distance;
      this.priorities = priorities;
    }
  }

  private enum Method {
    BEST_VIEW("App: hợp ý nhất"),
    BEST_VALUE("App: đáng tiền nhất"),
    CHEAPEST_OPTION("App: rẻ nhất"),
    /** Chỉ dùng để xem nêu ý thích ra thì có khác gì không. */
    BEST_VIEW_WITHOUT_WISH("App, không nêu ý thích"),
    RANDOM("Ngẫu nhiên"),
    CHEAPEST("Rẻ nhất, bốc thăm"),
    /** Để tách phần hơn nhờ chọn khéo ra khỏi phần hơn nhờ trả nhiều tiền. */
    RANDOM_SAME_PRICE("Ngẫu nhiên, cùng giá với hợp ý nhất");

    final String label;

    Method(String label) {
      this.label = label;
    }
  }

  /** Số đo thật của một ghế, chưa đổi ra điểm. */
  private record Measures(
      double distance, double screenAngle, double offAxis, double elevation, Integer cValueMm) {}

  /**
   * @param medianDistance một nửa số ghế trong phòng gần hơn chừng này
   */
  private record Show(
      Place place, List<OfferedSeat> seats, Map<Long, Measures> measures, double medianDistance) {}

  private record Room(
      long seed, Show show, Crowd crowd, int percentTaken, int copy, SplittableRandom random) {}

  private record Scenario(
      Room room, int partySize, Budget budget, boolean mustSitTogether, Wish wish) {

    SeatWishes wishes(Wish wish) {
      return new SeatWishes(
          partySize,
          budget.of(room.show().seats(), partySize),
          BudgetScope.TOTAL,
          mustSitTogether,
          wish.distance,
          wish.priorities);
    }
  }

  /** Nhóm ghế mà mỗi cách chọn ra. Rỗng nếu không có nhóm nào thoả điều kiện. */
  private record Outcome(Scenario scenario, Map<Method, Pick> picks) {
    Place place() {
      return scenario.room().show().place();
    }
  }

  /**
   * Một nhóm ghế đã chọn, các số đo là trung bình của cả nhóm.
   *
   * @param offAxis độ lệch khỏi trục giữa, không phân biệt trái phải
   * @param elevation độ ngước hay cúi, không phân biệt lên xuống
   * @param upward chỉ tính độ ngước, ghế nhìn ngang hay nhìn xuống là 0
   * @param clear phần ghế trong nhóm thấy rõ qua đầu hàng trước, từ 0 đến 1
   * @param spread mét, giữa hai người ngồi xa nhau nhất trong nhóm
   */
  private record Pick(
      List<OfferedSeat> seats,
      long total,
      double score,
      int lowestScore,
      double distance,
      double offMedian,
      double screenAngle,
      double offAxis,
      double elevation,
      double upward,
      double clear,
      boolean together,
      double spread) {

    double price() {
      return (double) total / seats.size();
    }
  }

  @Autowired AdvisorRepository repository;
  @Autowired JdbcClient jdbc;

  @Test
  void measure() throws IOException {
    List<Show> shows = Stream.of(Place.values()).map(this::load).toList();
    List<Outcome> outcomes =
        SEEDS.stream().flatMap(seed -> rooms(seed, shows).stream()).toList().parallelStream()
            .flatMap(room -> outcomes(room).stream())
            .toList();
    List<Outcome> main = outcomes.stream().filter(hasSeed(SEEDS.getFirst())).toList();
    writeRawData(main);
    Files.writeString(DOCS.resolve("danh-gia-goi-y-bang.md"), report(main, outcomes));
  }

  private static Predicate<Outcome> hasSeed(long seed) {
    return outcome -> outcome.scenario().room().seed() == seed;
  }

  private Show load(Place place) {
    long session =
        jdbc.sql(
                """
                SELECT min(s.id) FROM event_sessions s
                JOIN venues v ON v.id = s.venue_id
                JOIN events e ON e.id = s.event_id
                WHERE v.code = :venue AND e.title = :event
                  AND to_char(s.starts_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI') = :time
                """)
            .param("venue", place.venue)
            .param("event", place.event)
            .param("time", place.time)
            .query(Long.class)
            .single();
    List<OfferedSeat> seats = repository.findSeats(session);
    Map<Long, Measures> measures = new HashMap<>();
    jdbc.sql(
            """
            SELECT seat_views.* FROM seat_views
            JOIN session_seats USING (seat_id) WHERE session_id = :session
            """)
        .param("session", session)
        .query(row -> {
          measures.put(
              row.getLong("seat_id"),
              new Measures(
                  row.getDouble("distance"),
                  row.getDouble("horizontal_angle"),
                  row.getDouble("off_axis_angle"),
                  row.getDouble("elevation_angle"),
                  row.getObject("c_value_mm", Integer.class)));
        });
    double[] distances = seats.stream().mapToDouble(OfferedSeat::distance).sorted().toArray();
    return new Show(place, seats, measures, distances[distances.length / 2]);
  }

  /**
   * Mỗi phòng có bộ số ngẫu nhiên riêng, chia sẵn theo thứ tự, nên chạy song song vẫn ra như cũ.
   */
  private static List<Room> rooms(long seed, List<Show> shows) {
    var random = new SplittableRandom(seed);
    List<Room> rooms = new ArrayList<>();
    for (Show show : shows) {
      for (Crowd crowd : Crowd.values()) {
        for (int percent : PERCENTS_TAKEN) {
          for (int copy = 1; copy <= ROOMS_PER_CASE; copy++) {
            rooms.add(new Room(seed, show, crowd, percent, copy, random.split()));
          }
        }
      }
    }
    return rooms;
  }

  private static List<Outcome> outcomes(Room room) {
    Set<Long> taken = taken(room);
    List<Outcome> outcomes = new ArrayList<>();
    for (Scenario scenario : scenarios(room)) outcomes.add(outcome(scenario, taken));
    return outcomes;
  }

  private static List<Scenario> scenarios(Room room) {
    List<Scenario> scenarios = new ArrayList<>();
    for (int partySize : PARTY_SIZES) {
      for (Budget budget : Budget.values()) {
        scenarios.add(new Scenario(room, partySize, budget, true, Wish.NONE));
        if (partySize > 1) {
          scenarios.add(new Scenario(room, partySize, budget, false, Wish.NONE));
        }
      }
    }
    for (Wish wish : Wish.values()) {
      if (wish != Wish.NONE) {
        scenarios.add(new Scenario(room, WISH_PARTY_SIZE, Budget.NONE, true, wish));
      }
    }
    return scenarios;
  }

  /** Bán dần cho từng nhóm khách tới khi đủ mức kín chỗ. Không dùng điểm của ghế để chọn chỗ. */
  private static Set<Long> taken(Room room) {
    List<OfferedSeat> free = new ArrayList<>(room.show().seats());
    SplittableRandom random = room.random();
    int left = Math.round(free.size() * room.percentTaken() / 100f);
    Set<Long> taken = new HashSet<>();
    while (left > 0) {
      int size = Math.min(left, 1 + random.nextInt(LARGEST_BUYER));
      List<List<OfferedSeat>> places = SeatGroups.together(free, size).toList();
      if (places.isEmpty()) places = SeatGroups.together(free, 1).toList();
      List<OfferedSeat> bought = oneOf(places, random);
      if (room.crowd() == Crowd.CENTER_FIRST) {
        for (int i = 1; i < PLACES_COMPARED; i++) {
          List<OfferedSeat> other = oneOf(places, random);
          if (fromCenter(other) < fromCenter(bought)) bought = other;
        }
      }
      List<OfferedSeat> sold = List.copyOf(bought);
      sold.forEach(seat -> taken.add(seat.id()));
      free.removeAll(sold);
      left -= sold.size();
    }
    return taken;
  }

  /** Mét, tính theo bề ngang phòng. */
  private static double fromCenter(List<OfferedSeat> group) {
    return Math.abs(group.stream().mapToDouble(OfferedSeat::x).average().orElseThrow());
  }

  private static Outcome outcome(Scenario scenario, Set<Long> taken) {
    Show show = scenario.room().show();
    SplittableRandom random = scenario.room().random();
    SeatWishes wishes = scenario.wishes(scenario.wish());
    List<OfferedSeat> free =
        show.seats().stream().filter(seat -> !taken.contains(seat.id())).toList();

    Map<Method, List<OfferedSeat>> chosen = new EnumMap<>(Method.class);
    SeatAdvice advice = SeatAdvisor.advise(show.seats(), taken, wishes);
    chosen.put(Method.BEST_VIEW, option(advice, Reason.BEST_VIEW, show));
    if (scenario.wish() == Wish.NONE) {
      chosen.put(Method.BEST_VALUE, option(advice, Reason.BEST_VALUE, show));
      chosen.put(Method.CHEAPEST_OPTION, option(advice, Reason.CHEAPEST, show));
    } else {
      SeatAdvice plain = SeatAdvisor.advise(show.seats(), taken, scenario.wishes(Wish.NONE));
      chosen.put(Method.BEST_VIEW_WITHOUT_WISH, option(plain, Reason.BEST_VIEW, show));
    }

    if (wishes.mustSitTogether()) {
      List<List<OfferedSeat>> groups =
          SeatGroups.together(free, wishes.partySize())
              .filter(group -> wishes.affords(new SeatGroup(group, 0)))
              .toList();
      if (!groups.isEmpty()) {
        chosen.put(Method.RANDOM, oneOf(groups, random));
        long lowest = groups.stream().mapToLong(SeatAdvisorEvaluation::total).min().orElseThrow();
        chosen.put(Method.CHEAPEST, oneOf(costing(groups, lowest), random));
        if (scenario.wish() == Wish.NONE && chosen.get(Method.BEST_VIEW) != null) {
          long same = total(chosen.get(Method.BEST_VIEW));
          chosen.put(Method.RANDOM_SAME_PRICE, oneOf(costing(groups, same), random));
        }
      }
    } else {
      chosen.put(Method.RANDOM, randomSeats(free, wishes, random));
      chosen.put(Method.CHEAPEST, cheapestSeats(free, wishes, random));
    }
    chosen.values().removeIf(Objects::isNull);

    if (!chosen.isEmpty() && chosen.size() < (wishes.mustSitTogether() ? 4 : 5)) {
      throw new IllegalStateException("Cách này tìm được ghế mà cách kia thì không: " + chosen);
    }
    Map<Method, Pick> picks = new EnumMap<>(Method.class);
    chosen.forEach((method, group) -> {
      checkRules(group, taken, wishes);
      picks.put(method, pick(group, show));
    });
    return new Outcome(scenario, picks);
  }

  /** Cách chọn nào cũng phải theo đúng một bộ điều kiện, sai thì dừng, không ghi kết quả. */
  private static void checkRules(List<OfferedSeat> group, Set<Long> taken, SeatWishes wishes) {
    var asGroup = new SeatGroup(group, 0);
    if (new HashSet<>(group).size() != wishes.partySize()
        || group.stream().anyMatch(seat -> taken.contains(seat.id()))
        || !wishes.affords(asGroup)
        || (wishes.mustSitTogether() && !asGroup.isTogether())) {
      throw new IllegalStateException("Nhóm ghế sai điều kiện: " + group + ", " + wishes);
    }
  }

  private static List<OfferedSeat> option(SeatAdvice advice, Reason reason, Show show) {
    return advice.options().stream()
        .filter(option -> option.reasons().contains(reason))
        .findFirst()
        .map(option ->
            show.seats().stream().filter(seat -> option.seatIds().contains(seat.id())).toList())
        .orElse(null);
  }

  private static List<List<OfferedSeat>> costing(List<List<OfferedSeat>> groups, long total) {
    return groups.stream().filter(group -> total(group) == total).toList();
  }

  /** Bốc từng ghế một, bỏ qua ghế mà lấy rồi thì không đủ tiền cho những người còn lại. */
  private static List<OfferedSeat> randomSeats(
      List<OfferedSeat> free, SeatWishes wishes, SplittableRandom random) {
    if (cheapestSeats(free, wishes, random) == null) return null;
    List<OfferedSeat> pool =
        new ArrayList<>(
            free.stream().sorted(Comparator.comparingLong(OfferedSeat::price)).toList());
    long money = wishes.budget() == null ? Long.MAX_VALUE : wishes.budget();
    List<OfferedSeat> picked = new ArrayList<>();
    for (int others = wishes.partySize() - 1; others >= 0; others--) {
      long forOthers = total(pool.subList(0, others));
      long most = money - forOthers;
      int affordable = others;
      while (affordable < pool.size() && pool.get(affordable).price() <= most) affordable++;
      OfferedSeat seat = pool.remove(random.nextInt(affordable));
      picked.add(seat);
      money -= seat.price();
    }
    return inRoomOrder(picked, free);
  }

  /** Các ghế rẻ nhất, bằng giá thì bốc thăm. {@code null} nếu không đủ ghế hay không đủ tiền. */
  private static List<OfferedSeat> cheapestSeats(
      List<OfferedSeat> free, SeatWishes wishes, SplittableRandom random) {
    if (free.size() < wishes.partySize()) return null;
    List<OfferedSeat> shuffled = new ArrayList<>(free);
    for (int i = shuffled.size() - 1; i > 0; i--) {
      Collections.swap(shuffled, i, random.nextInt(i + 1));
    }
    shuffled.sort(Comparator.comparingLong(OfferedSeat::price));
    List<OfferedSeat> picked = shuffled.subList(0, wishes.partySize());
    return wishes.affords(new SeatGroup(picked, 0)) ? inRoomOrder(picked, free) : null;
  }

  private static List<OfferedSeat> inRoomOrder(List<OfferedSeat> picked, List<OfferedSeat> free) {
    return free.stream().filter(picked::contains).toList();
  }

  private static <T> T oneOf(List<T> items, SplittableRandom random) {
    return items.get(random.nextInt(items.size()));
  }

  private static long total(List<OfferedSeat> group) {
    return group.stream().mapToLong(OfferedSeat::price).sum();
  }

  private static Pick pick(List<OfferedSeat> group, Show show) {
    List<Measures> measures = group.stream().map(seat -> show.measures().get(seat.id())).toList();
    ToDoubleFunction<ToDoubleFunction<Measures>> average =
        number -> measures.stream().mapToDouble(number).average().orElseThrow();
    double spread =
        group.stream()
            .flatMapToDouble(one -> group.stream().mapToDouble(one::squaredDistanceTo))
            .max()
            .orElseThrow();
    return new Pick(
        group,
        total(group),
        group.stream().mapToInt(OfferedSeat::score).average().orElseThrow(),
        group.stream().mapToInt(OfferedSeat::score).min().orElseThrow(),
        average.applyAsDouble(Measures::distance),
        average.applyAsDouble(seat -> Math.abs(seat.distance() - show.medianDistance())),
        average.applyAsDouble(Measures::screenAngle),
        average.applyAsDouble(seat -> Math.abs(seat.offAxis())),
        average.applyAsDouble(seat -> Math.abs(seat.elevation())),
        average.applyAsDouble(seat -> Math.max(0, seat.elevation())),
        average.applyAsDouble(seat ->
            // Hàng đầu không có ai phía trước nên coi như thấy rõ.
            seat.cValueMm() == null || seat.cValueMm() >= show.place().clearMm ? 1 : 0),
        new SeatGroup(group, 0).isTogether(),
        Math.sqrt(spread));
  }

  // Phần dưới chỉ ghi kết quả ra file.

  private static void writeRawData(List<Outcome> outcomes) throws IOException {
    Path file = DOCS.resolve("danh-gia-goi-y.csv.gz");
    try (Writer out =
        new OutputStreamWriter(
            new GZIPOutputStream(Files.newOutputStream(file)), StandardCharsets.UTF_8)) {
      out.write(
          "scenario,venue,crowd,percent_taken,copy,party_size,budget_level,budget,must_sit_together,wish,method,seats,total,score,lowest_score,distance_m,off_median_distance_m,screen_angle_deg,off_axis_deg,elevation_deg,upward_deg,clear_share,together,spread_m\n");
      for (int i = 0; i < outcomes.size(); i++) {
        Scenario scenario = outcomes.get(i).scenario();
        Room room = scenario.room();
        Long budget = scenario.wishes(scenario.wish()).budget();
        String start =
            Stream.of(
                    i + 1,
                    room.show().place().venue,
                    room.crowd(),
                    room.percentTaken(),
                    room.copy(),
                    scenario.partySize(),
                    scenario.budget(),
                    budget == null ? "" : budget,
                    scenario.mustSitTogether(),
                    scenario.wish())
                .map(Object::toString)
                .collect(Collectors.joining(","));
        Map<Method, Pick> picks = outcomes.get(i).picks();
        if (picks.isEmpty()) out.write(start + ",NO_SEATS" + ",".repeat(13) + "\n");
        for (var entry : picks.entrySet()) {
          Pick pick = entry.getValue();
          out.write(
              String.format(
                  Locale.ROOT,
                  "%s,%s,%s,%d,%.2f,%d,%.2f,%.2f,%.2f,%.2f,%.2f,%.2f,%.3f,%b,%.2f\n",
                  start,
                  entry.getKey(),
                  pick.seats().stream()
                      .map(seat -> seat.section() + " " + seat.row() + seat.number())
                      .collect(Collectors.joining(";")),
                  pick.total(),
                  pick.score(),
                  pick.lowestScore(),
                  pick.distance(),
                  pick.offMedian(),
                  pick.screenAngle(),
                  pick.offAxis(),
                  pick.elevation(),
                  pick.upward(),
                  pick.clear(),
                  pick.together(),
                  pick.spread()));
        }
      }
    }
  }

  private record Column(String name, int decimals, ToDoubleFunction<Pick> number) {}

  private static final Column PRICE = new Column("Giá mỗi vé (nghìn)", 0, p -> p.price() / 1000);
  private static final Column SCORE = new Column("Điểm trung bình", 1, Pick::score);
  private static final Column LOWEST = new Column("Điểm ghế kém nhất", 1, Pick::lowestScore);
  private static final Column DISTANCE = new Column("Khoảng cách (m)", 1, Pick::distance);
  private static final Column SCREEN = new Column("Góc nhìn màn hình (độ)", 1, Pick::screenAngle);
  private static final Column OFF_AXIS = new Column("Lệch trục (độ)", 1, Pick::offAxis);
  private static final Column NECK = new Column("Ngước hoặc cúi (độ)", 1, Pick::elevation);
  private static final Column UPWARD = new Column("Phải ngước (độ)", 1, Pick::upward);
  private static final Column CLEAR = new Column("Ghế thấy rõ (%)", 0, p -> 100 * p.clear());
  private static final Column TOGETHER =
      new Column("Nhóm ngồi liền (%)", 0, p -> p.together() ? 100 : 0);
  private static final Column SPREAD = new Column("Hai người xa nhau nhất (m)", 1, Pick::spread);

  private static final List<Method> THREE_WAYS =
      List.of(Method.BEST_VIEW, Method.RANDOM, Method.CHEAPEST);

  private static String report(List<Outcome> main, List<Outcome> allSeeds) {
    var text = new StringBuilder();
    int rooms =
        Place.values().length * Crowd.values().length * PERCENTS_TAKEN.size() * ROOMS_PER_CASE;
    text.append("# Bảng số liệu: gợi ý ghế so với chọn ngẫu nhiên và chọn rẻ nhất\n\n");
    text.append(
        "File này do `SeatAdvisorEvaluation` ghi ra, đừng sửa tay. Cách đo, nhận xét và giới hạn: [danh-gia-goi-y.md](danh-gia-goi-y.md). Dữ liệu thô: [danh-gia-goi-y.csv.gz](danh-gia-goi-y.csv.gz).\n\n");
    text.append(
        "Seed %d, %d phòng giả lập, %d tình huống.\n"
            .formatted(SEEDS.getFirst(), rooms, main.size()));

    List<Outcome> together =
        main.stream()
            .filter(o -> o.scenario().mustSitTogether() && o.scenario().wish() == Wish.NONE)
            .toList();
    List<Outcome> split = main.stream().filter(o -> !o.scenario().mustSitTogether()).toList();
    List<Outcome> wishful = main.stream().filter(o -> o.scenario().wish() != Wish.NONE).toList();

    text.append("\n## 0. Số tình huống không có nhóm ghế nào thoả điều kiện\n\n");
    text.append("Các tình huống này bị bỏ ở mọi cách chọn.\n\n");
    text.append(
        "| Nơi diễn | Phải ngồi liền | Được ngồi tách | Có nêu ý thích |\n|---|---|---|---|\n");
    for (Place place : Place.values()) {
      text.append("| %s |".formatted(place.label));
      for (List<Outcome> some : List.of(together, split, wishful)) {
        List<Outcome> here = at(place, some);
        long none = here.stream().filter(o -> o.picks().isEmpty()).count();
        text.append(" %d/%d |".formatted(none, here.size()));
      }
      text.append('\n');
    }

    text.append("\n## 1. Phải ngồi liền nhau, không nêu ý thích\n");
    List<Method> every =
        Arrays.stream(Method.values()).filter(m -> m != Method.BEST_VIEW_WITHOUT_WISH).toList();
    for (Place place : Place.values()) {
      List<Column> columns =
          List.of(
              PRICE,
              SCORE,
              LOWEST,
              place == Place.CINEMA ? SCREEN : DISTANCE,
              OFF_AXIS,
              NECK,
              CLEAR);
      heading(text, place, at(place, together));
      table(text, at(place, together), every, columns);
    }

    text.append("\n## 2. Đối đầu từng tình huống, theo điểm trung bình của nhóm\n\n");
    text.append("Tính trên các tình huống ở mục 1. Hơn hay kém dưới 0,05 điểm tính là bằng.\n\n");
    text.append("| Nơi diễn | So | Hơn | Bằng | Kém |\n|---|---|---|---|---|\n");
    for (Place place : Place.values()) {
      List<Outcome> here = at(place, together);
      duel(text, place, here, Method.BEST_VIEW, Method.RANDOM);
      duel(text, place, here, Method.BEST_VIEW, Method.CHEAPEST);
      duel(text, place, here, Method.BEST_VIEW, Method.RANDOM_SAME_PRICE);
      duel(text, place, here, Method.BEST_VALUE, Method.RANDOM);
      duel(text, place, here, Method.CHEAPEST_OPTION, Method.CHEAPEST);
    }

    text.append(
        "\n## 3. Theo ngân sách\n\nMỗi ô: điểm trung bình, trong ngoặc là giá mỗi vé (nghìn).\n");
    List<Method> byBudget =
        List.of(Method.BEST_VIEW, Method.BEST_VALUE, Method.RANDOM, Method.CHEAPEST);
    breakdown(text, together, byBudget, Budget.values(), b -> b.label, s -> s.budget());

    text.append(
        "\n## 4. Theo mức kín chỗ\n\nMỗi ô: điểm trung bình, trong ngoặc là giá mỗi vé (nghìn).\n");
    breakdown(
        text,
        together,
        byBudget,
        PERCENTS_TAKEN.toArray(Integer[]::new),
        percent -> percent + "% đã bán",
        s -> s.room().percentTaken());

    text.append(
        "\n## 5. Theo kiểu bán trước\n\nMỗi ô: điểm trung bình, trong ngoặc là giá mỗi vé (nghìn).\n");
    breakdown(text, together, byBudget, Crowd.values(), c -> c.label, s -> s.room().crowd());

    text.append(
        "\n## 6. Theo số người\n\nMỗi ô: điểm trung bình, trong ngoặc là giá mỗi vé (nghìn).\n");
    breakdown(
        text,
        together,
        byBudget,
        PARTY_SIZES.toArray(Integer[]::new),
        size -> size + " người",
        Scenario::partySize);

    text.append("\n## 7. Được ngồi tách, không nêu ý thích\n");
    List<Method> forSplit =
        every.stream().filter(method -> method != Method.RANDOM_SAME_PRICE).toList();
    for (Place place : Place.values()) {
      heading(text, place, at(place, split));
      table(text, at(place, split), forSplit, List.of(PRICE, SCORE, LOWEST, TOGETHER, SPREAD));
    }

    splitForNoReason(text, split, together);

    text.append("\n## 8. Có nêu ý thích\n\n");
    text.append(
        "%d người, ngồi liền, không giới hạn ngân sách. Số đo là đúng thứ người dùng nêu, chưa đổi ra điểm.\n\n"
            .formatted(WISH_PARTY_SIZE));
    wishes(text, wishful);

    text.append("\n## 9. Đo lại với seed khác\n\n");
    text.append("Điểm trung bình ở mục 1.\n\n");
    text.append("| Nơi diễn | Seed |");
    THREE_WAYS.forEach(method -> text.append(" %s |".formatted(method.label)));
    text.append("\n|---|---|---|---|---|\n");
    for (Place place : Place.values()) {
      for (long seed : SEEDS) {
        List<Outcome> own =
            at(place, allSeeds).stream()
                .filter(hasSeed(seed))
                .filter(o -> o.scenario().mustSitTogether() && o.scenario().wish() == Wish.NONE)
                .toList();
        text.append("| %s | %d |".formatted(place.label, seed));
        THREE_WAYS.forEach(method -> text.append(" %s |".formatted(mean(own, method, SCORE))));
        text.append('\n');
      }
    }
    return text.toString();
  }

  /** Bảng này thêm vào sau khi xem kết quả lần đầu. */
  private static void splitForNoReason(
      StringBuilder text, List<Outcome> split, List<Outcome> together) {
    Map<String, Pick> bestTogether = new HashMap<>();
    for (Outcome outcome : together) {
      Pick best = outcome.picks().get(Method.BEST_VIEW);
      if (best != null) bestTogether.put(sameCase(outcome.scenario()), best);
    }
    text.append("\n### Đưa nhóm ngồi tách dù vẫn còn nhóm ngồi liền\n\n");
    text.append(
        "Chỉ xét lựa chọn \"hợp ý nhất\", ở các tình huống mà vẫn có nhóm ngồi liền đủ tiền mua. Bảng này thêm vào sau khi xem kết quả lần đầu.\n\n");
    text.append(
        "| Nơi diễn | Còn nhóm ngồi liền | App vẫn đưa nhóm tách | Điểm được thêm nhờ tách |\n|---|---|---|---|\n");
    for (Place place : Place.values()) {
      int possible = 0;
      List<Double> gains = new ArrayList<>();
      for (Outcome outcome : at(place, split)) {
        Pick best = outcome.picks().get(Method.BEST_VIEW);
        Pick other = bestTogether.get(sameCase(outcome.scenario()));
        if (best == null || other == null) continue;
        possible++;
        if (!best.together()) gains.add(best.score() - other.score());
      }
      double gain = gains.stream().mapToDouble(Double::doubleValue).average().orElse(0);
      text.append(
          "| %s | %d | %d (%s%%) | %s |\n"
              .formatted(
                  place.label,
                  possible,
                  gains.size(),
                  number(100.0 * gains.size() / possible, 0),
                  number(gain, 1)));
    }
  }

  /** Giống nhau hết, chỉ khác chuyện có phải ngồi liền hay không. */
  private static String sameCase(Scenario scenario) {
    Room room = scenario.room();
    return Stream.of(
            room.show().place(),
            room.crowd(),
            room.percentTaken(),
            room.copy(),
            scenario.partySize(),
            scenario.budget())
        .map(Object::toString)
        .collect(Collectors.joining(" "));
  }

  private static List<Outcome> at(Place place, List<Outcome> outcomes) {
    return outcomes.stream().filter(outcome -> outcome.place() == place).toList();
  }

  private static void heading(StringBuilder text, Place place, List<Outcome> outcomes) {
    long found = outcomes.stream().filter(outcome -> !outcome.picks().isEmpty()).count();
    text.append("\n### %s (%d tình huống)\n\n".formatted(place.label, found));
  }

  private static void table(
      StringBuilder text, List<Outcome> outcomes, List<Method> methods, List<Column> columns) {
    text.append("| Cách chọn |");
    columns.forEach(column -> text.append(" %s |".formatted(column.name())));
    text.append("\n|---|").append("---|".repeat(columns.size())).append('\n');
    for (Method method : methods) {
      text.append("| %s |".formatted(method.label));
      columns.forEach(column -> text.append(" %s |".formatted(mean(outcomes, method, column))));
      text.append('\n');
    }
  }

  private static String mean(List<Outcome> outcomes, Method method, Column column) {
    return outcomes.stream()
        .map(outcome -> outcome.picks().get(method))
        .filter(Objects::nonNull)
        .mapToDouble(column.number())
        .average()
        .stream()
        .mapToObj(value -> number(value, column.decimals()))
        .findFirst()
        .orElse("không có");
  }

  private static String number(double value, int decimals) {
    return String.format(Locale.ROOT, "%." + decimals + "f", value).replace('.', ',');
  }

  private static void duel(
      StringBuilder text, Place place, List<Outcome> outcomes, Method one, Method other) {
    double[] gaps =
        outcomes.stream()
            .map(Outcome::picks)
            .filter(picks -> !picks.isEmpty())
            .mapToDouble(picks -> picks.get(one).score() - picks.get(other).score())
            .toArray();
    long better = Arrays.stream(gaps).filter(gap -> gap >= 0.05).count();
    long worse = Arrays.stream(gaps).filter(gap -> gap <= -0.05).count();
    text.append(
        "| %s | %s với %s | %s%% | %s%% | %s%% |\n"
            .formatted(
                place.label,
                one.label,
                other.label.toLowerCase(Locale.ROOT),
                number(100.0 * better / gaps.length, 1),
                number(100.0 * (gaps.length - better - worse) / gaps.length, 1),
                number(100.0 * worse / gaps.length, 1)));
  }

  private static <K> void breakdown(
      StringBuilder text,
      List<Outcome> outcomes,
      List<Method> methods,
      K[] keys,
      Function<K, String> label,
      Function<Scenario, K> keyOf) {
    text.append("\n| Nơi diễn | Trường hợp |");
    methods.forEach(method -> text.append(" %s |".formatted(method.label)));
    text.append("\n|---|---|").append("---|".repeat(methods.size())).append('\n');
    for (Place place : Place.values()) {
      for (K key : keys) {
        List<Outcome> some =
            at(place, outcomes).stream()
                .filter(outcome -> keyOf.apply(outcome.scenario()).equals(key))
                .toList();
        text.append("| %s | %s |".formatted(place.label, label.apply(key)));
        for (Method method : methods) {
          text.append(" %s (%s) |".formatted(mean(some, method, SCORE), mean(some, method, PRICE)));
        }
        text.append('\n');
      }
    }
  }

  private static void wishes(StringBuilder text, List<Outcome> outcomes) {
    Map<Wish, List<Column>> columns = new EnumMap<>(Wish.class);
    columns.put(Wish.NEAR, List.of(DISTANCE));
    columns.put(Wish.MEDIUM, List.of(new Column("Cách mức giữa phòng (m)", 1, Pick::offMedian)));
    columns.put(Wish.FAR, List.of(DISTANCE));
    columns.put(Wish.CENTER, List.of(OFF_AXIS));
    columns.put(Wish.CLEAR_VIEW, List.of(CLEAR));
    columns.put(Wish.EASY_ON_NECK, List.of(UPWARD, NECK, SCORE));
    Set<Method> methods =
        new LinkedHashSet<>(
            List.of(
                Method.BEST_VIEW, Method.BEST_VIEW_WITHOUT_WISH, Method.RANDOM, Method.CHEAPEST));
    text.append("| Nơi diễn | Ý thích | Số đo |");
    methods.forEach(method ->
        text.append(
            " %s |".formatted(method == Method.BEST_VIEW ? "App, có nêu ý thích" : method.label)));
    text.append("\n|---|---|---|").append("---|".repeat(methods.size())).append('\n');
    for (Place place : Place.values()) {
      columns.forEach((wish, numbers) -> {
        List<Outcome> some =
            at(place, outcomes).stream().filter(o -> o.scenario().wish() == wish).toList();
        for (Column column : numbers) {
          text.append("| %s | %s | %s |".formatted(place.label, wish.label, column.name()));
          methods.forEach(method -> text.append(" %s |".formatted(mean(some, method, column))));
          text.append('\n');
        }
      });
    }
  }
}
