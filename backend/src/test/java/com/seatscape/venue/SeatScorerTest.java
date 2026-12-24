package com.seatscape.venue;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

import com.seatscape.venue.LayoutConfig.ArcSection;
import com.seatscape.venue.LayoutConfig.Focus;
import com.seatscape.venue.LayoutConfig.Section;
import com.seatscape.venue.LayoutConfig.StraightSection;
import com.seatscape.venue.ScoringFormula.Criterion;
import com.seatscape.venue.ScoringFormula.Point;
import java.io.IOException;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import tools.jackson.databind.json.JsonMapper;

class SeatScorerTest {

  private static final ScoringFormula CINEMA = formula(VenueType.CINEMA);
  private static final ScoringFormula CONCERT = formula(VenueType.CONCERT);

  private static ScoringFormula formula(VenueType type) {
    try {
      return new ScoringFormulas(JsonMapper.shared()).forType(type);
    } catch (IOException e) {
      throw new AssertionError(e);
    }
  }

  /** Màn hình rộng 12 m, tâm cao 1,2 m bằng đúng tầm mắt ở hàng đầu, mép dưới chạm sàn. */
  private static List<SeatView> scoreBeforeEyeLevelScreen(Section section) {
    var layout =
        new LayoutConfig(
            1, VenueType.CINEMA, false, 1.2, new Focus(0, 1.2, 0, 12, 2.4), null, List.of(section));
    return SeatScorer.score(layout, CINEMA);
  }

  private static Section oneRow(int seats, double spacing, double y, double z) {
    return new StraightSection(
        "MAIN", SeatType.ROCKER, 1, seats, y, z, 0, 1, 0, spacing, List.of(), 1.2, RowEnds.OPEN);
  }

  @Test
  void measuresSeatsByHandCalculatedGeometry() {
    List<SeatView> row = scoreBeforeEyeLevelScreen(oneRow(3, 6, 0, 6));

    // Cách màn hình 6 m, mỗi bên màn hình 6 m: hai tam giác vuông cân, mỗi bên 45 độ.
    SeatView centre = row.get(1);
    assertThat(centre.distance()).isEqualTo(6);
    assertThat(centre.horizontalAngle()).isEqualTo(90);
    assertThat(centre.offAxisAngle()).isZero();
    assertThat(centre.elevationAngle()).isZero();

    // Ngồi thẳng mép phải: mép phải ngay trước mặt, mép trái cách 12 m ngang, atan(12 / 6) = 63,4.
    SeatView right = row.get(2);
    assertThat(right.distance()).isEqualTo(8.49);
    assertThat(right.horizontalAngle()).isEqualTo(63.4);
    assertThat(right.offAxisAngle()).isEqualTo(45);
    assertThat(row.get(0).offAxisAngle()).isEqualTo(-45);

    // Mắt cao hơn tâm màn hình 6 m và cách 6 m: nhìn xuống 45 độ.
    assertThat(scoreBeforeEyeLevelScreen(oneRow(1, 6, 6, 6)).getFirst().elevationAngle())
        .isEqualTo(-45);
  }

  @ParameterizedTest
  @CsvSource({
    // D = 6, R = 1,2, T = 1,5. C = 6 * (N + 1,2) / 7,5 - 1,2.
    "0.30, 0, 0",
    "0.45, 120, 20",
    "0.4875, 150, 60",
    "0.55, 200, 100",
    "0.60, 240, 100",
    "0, -240, 0",
  })
  void measuresHowFarTheSightlineClearsTheHeadInFront(double riser, int cValueMm, int score) {
    var twoRows =
        new StraightSection(
            "MAIN", SeatType.ROCKER, 2, 1, 0, 6, 0, 1.5, riser, 0.6, List.of(), 1.2, RowEnds.OPEN);
    SeatView second = scoreBeforeEyeLevelScreen(twoRows).getLast();

    assertThat(second.cValueMm()).isEqualTo(cValueMm);
    assertThat(second.scores().cValueMm()).isEqualTo(score);
  }

  /** Sàn phẳng một hàng rộng 3 m ở cách sân khấu 8 m, khán đài nửa vòng tròn bán kính 18 m. */
  private static LayoutConfig floorAndStand() {
    return LayoutGeneratorTest.concert(
        new StraightSection(
            "Sàn", SeatType.ROCKER, 1, 5, 0, 8, 0, 1, 0, 0.6, List.of(), 1.2, RowEnds.OPEN),
        new ArcSection(
            "Tầng 1", SeatType.ROCKER, 2, 0.3, 18, 2, 0.4, 180, 1, 0.6, 1.2, RowEnds.OPEN));
  }

  @Test
  void theHeadInFrontMayBelongToAnotherSection() {
    LayoutConfig layout = floorAndStand();
    List<SeatPosition> seats = LayoutGenerator.seats(layout);
    List<SeatView> views = SeatScorer.score(layout, CONCERT);

    assertThat(views.subList(0, 5)).allMatch(view -> view.cValueMm() == null);
    int middle = -1;
    for (int i = 5; i < seats.size() && seats.get(i).row().equals("A"); i++) {
      if (Math.abs(seats.get(i).x()) < 0.31) middle = i;
    }
    // Tầng 1, hàng A, giữa: tới điểm nhìn (0; -2) là 20 m, hàng ghế sàn cách điểm đó 10 m.
    // R = 1,2 - 1,5 = -0,3. N = 0,3. C = 10 * (0,3 - 0,3) / 20 + 0,3 = 0,3 m.
    assertThat(views.get(middle).cValueMm()).isEqualTo(300);
    // Ngồi ở đầu cung thì tia nhìn không đi qua hàng ghế sàn, trước mặt không có ai.
    assertThat(views.get(5).cValueMm()).isNull();
    assertThat(views.get(5).scores().cValueMm()).isEqualTo(100);
    // Hàng B có hàng A ở ngay trước, dù ngồi ở đầu cung.
    assertThat(views.getLast().cValueMm()).isNotNull();
  }

  @Test
  void theRowThatBlocksMostCountsEvenWhenItIsNotTheNearest() {
    // Điểm cần thấy cao 0,7 m, thấp hơn mắt người ở sàn 0,5 m. Khu sau cao hơn 0,5 m, cách 16 m.
    // Hàng gần nhất (cách 14 m): 14 / 16 * 1 - 0,5 = 0,375 m, hàng đầu (cách 5 m): 5 / 16 - 0,5.
    var front =
        new StraightSection(
            "Trước", SeatType.ROCKER, 10, 1, 0, 5, 0, 1, 0, 0.6, List.of(), 1.2, RowEnds.OPEN);
    var back =
        new StraightSection(
            "Sau", SeatType.ROCKER, 1, 1, 0.5, 16, 0, 1, 0, 0.6, List.of(), 1.2, RowEnds.OPEN);
    var layout =
        new LayoutConfig(
            1,
            VenueType.CINEMA,
            false,
            1.2,
            new Focus(0, 3.2, 0, 12, 5),
            null,
            List.of(front, back));

    assertThat(SeatScorer.score(layout, CINEMA).getLast().cValueMm()).isEqualTo(-187);
  }

  @Test
  void roundsHalfAMillimetreUpDespiteFloatingPointNoise() {
    // Hàng B: 5,1 / 6,4 * (0,3 + 0,5) - 0,5 = 0,1375 m, máy tính ra 0,13749999999999994.
    var twoRows =
        new StraightSection(
            "MAIN", SeatType.ROCKER, 2, 1, 0, 5.1, 0, 1.3, 0.3, 0.6, List.of(), 1.2, RowEnds.OPEN);
    var layout =
        new LayoutConfig(
            1, VenueType.CINEMA, false, 1.2, new Focus(0, 3.2, 0, 12, 5), null, List.of(twoRows));

    assertThat(SeatScorer.score(layout, CINEMA).getLast().cValueMm()).isEqualTo(138);
  }

  @Test
  void countsBothPlacesWhereASightlineCrossesACurvedRow() {
    // Tia từ (-6; 6) tới (8; 0) cắt vòng tròn bán kính 5 m hai lần, ở 26% và 77% đường đi.
    var ring =
        new ArcSection("Vòng", SeatType.ROCKER, 1, 0, 5, 1, 0, 180, 1, 0.6, 1.2, RowEnds.OPEN);
    double[] crossings =
        SeatRow.of(ring, 0).crossings(new SeatRow.Point(-6, 6), new SeatRow.Point(8, 0)).toArray();

    assertThat(crossings).hasSize(2);
    assertThat(crossings[0]).isCloseTo(0.262, within(0.001));
    assertThat(crossings[1]).isCloseTo(0.772, within(0.001));
  }

  @Test
  void measuresCurvedRowsAlongTheSightline() {
    LayoutConfig layout =
        LayoutGeneratorTest.concert(
            new ArcSection(
                "Vòng", SeatType.ROCKER, 2, 0.3, 18, 2, 0.4, 90, 1, 0.6, 1.2, RowEnds.OPEN));
    List<SeatPosition> seats = LayoutGenerator.seats(layout);
    List<SeatView> views = SeatScorer.score(layout, CONCERT);

    for (int i = 0; i < seats.size(); i++) {
      SeatPosition seat = seats.get(i);
      if (seat.row().equals("A")) continue;
      // Đi dò từng milimét trên tia nhìn tới khi chạm vòng tròn bán kính 18 m của hàng A.
      double length = Math.hypot(seat.x(), seat.z() + 2);
      double t = 0;
      while (Math.hypot(seat.x() * (1 - t / length), seat.z() - (seat.z() + 2) * t / length) > 18) {
        t += 0.001;
      }
      double expected = ((length - t) * (0.4 + 0) / length - 0) * 1000;
      assertThat((double) views.get(i).cValueMm()).isCloseTo(expected, within(1.0));
    }
  }

  @Test
  void addsUpAConcertSeatByHand() {
    LayoutConfig layout =
        LayoutGeneratorTest.concert(
            new StraightSection(
                "Sàn", SeatType.ROCKER, 2, 1, 0, 17, 0, 1, 0, 0.6, List.of(), 1.2, RowEnds.OPEN));
    // Hàng B: mắt (0; 1,2; 18), giữa sân khấu (0; 2,5; -2), cách căn(20^2 + 1,3^2) = 20,04 m.
    // C = 19 * (0 - 0,3) / 20 + 0,3 = 0,015 m.
    assertThat(SeatScorer.score(layout, CONCERT).getLast())
        .isEqualTo(
            new SeatView(20.04, 38.5, 0, 3.7, 15, new SeatView.Scores(80, null, 100, 100, 12), 73));
    // 80 * 0,45 + 100 * 0,25 + 100 * 0,10 + 12 * 0,20 = 73,4
  }

  @Test
  void addsUpTheRealCinemaByHand() {
    LayoutConfig cinema = LayoutGeneratorTest.cinema(10, 15, 4, 11);
    List<SeatView> views = SeatScorer.score(cinema, CINEMA);

    // B8: mắt (0; 1,5; 7,1), tâm màn hình (0; 3,2; 0).
    SeatView b8 = views.get(15 + 7);
    assertThat(b8)
        .isEqualTo(
            new SeatView(7.3, 78.8, 0, 13.5, 176, new SeatView.Scores(null, 52, 100, 82, 81), 77));
    // 52 * 0,35 + 100 * 0,30 + 82 * 0,15 + 81 * 0,20 = 76,7
  }

  @Test
  void mirroredSeatsScoreTheSame() {
    assertMirrored(LayoutGeneratorTest.cinema(10, 14, 4, 10), CINEMA);
    assertMirrored(LayoutGeneratorTest.cinema(10, 15, 4, 11), CINEMA);
    assertMirrored(floorAndStand(), CONCERT);
  }

  private static void assertMirrored(LayoutConfig layout, ScoringFormula formula) {
    List<SeatView> views = SeatScorer.score(layout, formula);
    int start = 0;
    for (SeatRow row : LayoutGenerator.rows(layout)) {
      int size = row.seats().size();
      for (int i = 0; i < size; i++) {
        SeatView left = views.get(start + i);
        SeatView right = views.get(start + size - 1 - i);
        SeatView mirrored =
            new SeatView(
                right.distance(),
                right.horizontalAngle(),
                -right.offAxisAngle() + 0.0,
                right.elevationAngle(),
                right.cValueMm(),
                right.scores(),
                right.score());
        assertThat(left).isEqualTo(mirrored);
      }
      start += size;
    }
  }

  @Test
  void scoresStayBetweenZeroAndHundredEvenInOddRooms() {
    for (double spacing : new double[] {0.5, 6, 500}) {
      for (double y : new double[] {0, 5, 300}) {
        for (double z : new double[] {0.01, 6, 5000}) {
          var section =
              new StraightSection(
                  "Khu",
                  SeatType.FOLDING,
                  2,
                  3,
                  y,
                  z,
                  0,
                  0.6,
                  y,
                  spacing,
                  List.of(),
                  1.2,
                  RowEnds.OPEN);
          var cinema =
              new LayoutConfig(
                  1,
                  VenueType.CINEMA,
                  false,
                  1.2,
                  new Focus(0, 1.2, 0, 12, 2.4),
                  null,
                  List.of(section));
          assertInRange(SeatScorer.score(cinema, CINEMA));
          assertInRange(SeatScorer.score(LayoutGeneratorTest.concert(section), CONCERT));
        }
      }
    }
  }

  @Test
  void scoresStayInRangeOnCurvedStandsToo() {
    for (double radius : new double[] {1, 18, 35}) {
      for (double y : new double[] {0, 5, 300}) {
        var section =
            new ArcSection(
                "Vòng", SeatType.ROCKER, 3, y, radius, 1, y, 180, 1, 0.6, 1.2, RowEnds.OPEN);
        assertInRange(SeatScorer.score(LayoutGeneratorTest.concert(section), CONCERT));
      }
    }
  }

  private static void assertInRange(List<SeatView> views) {
    for (SeatView view : views) {
      var scores = view.scores();
      int size = scores.distance() == null ? scores.horizontalAngle() : scores.distance();
      assertThat(
              List.of(
                  size,
                  scores.offAxisAngle(),
                  scores.elevationAngle(),
                  scores.cValueMm(),
                  view.score()))
          .allMatch(score -> score >= 0 && score <= 100);
    }
  }

  @ParameterizedTest
  @CsvSource({"-5, 20", "10, 20", "15, 60", "20, 100", "30, 50", "99, 50"})
  void readsScoresOffTheCurve(double measured, int score) {
    var criterion =
        new Criterion(100, List.of(new Point(10, 20), new Point(20, 100), new Point(30, 50)));

    assertThat(criterion.scoreOf(measured)).isEqualTo(score);
  }

  @ParameterizedTest
  @CsvSource({
    // 100 - 27,9 / 30 * 50 = 53,5 và 14 / 20 * 85 = 59,5. Làm tròn lên, dù double tính ra x,4999.
    "77.9, 54",
    "24, 60",
  })
  void roundsHalvesLikeAPersonWould(double horizontalAngle, int score) {
    assertThat(CINEMA.horizontalAngle().scoreOf(horizontalAngle)).isEqualTo(score);
  }

  @Test
  void rejectsInvalidFormulas() {
    List<Point> flat = List.of(new Point(0, 50));
    var quarter = new Criterion(25, flat);
    assertThatThrownBy(
            () -> new ScoringFormula("x", null, quarter, quarter, quarter, new Criterion(30, flat)))
        .hasMessageContaining("105");
    assertThatThrownBy(() -> new ScoringFormula("x", quarter, quarter, quarter, quarter, quarter))
        .hasMessageContaining("một trong hai");
    assertThatThrownBy(() -> new Criterion(25, List.of(new Point(5, 0), new Point(5, 9))))
        .hasMessageContaining("tăng dần");
    assertThatThrownBy(() -> new Criterion(101, flat)).hasMessageContaining("weight");
    assertThatThrownBy(() -> new Point(0, 101)).hasMessageContaining("0 đến 100");
  }
}
