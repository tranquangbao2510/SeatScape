package com.seatscape.venue;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.seatscape.venue.LayoutConfig.Focus;
import com.seatscape.venue.LayoutConfig.Section;
import com.seatscape.venue.LayoutConfig.Shape;
import com.seatscape.venue.ScoringFormula.Criterion;
import com.seatscape.venue.ScoringFormula.Point;
import java.io.IOException;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import tools.jackson.databind.json.JsonMapper;

class SeatScorerTest {

  private static final ScoringFormula CINEMA = cinemaFormula();

  private static ScoringFormula cinemaFormula() {
    try {
      return new ScoringFormulas(JsonMapper.shared()).forType(VenueType.CINEMA);
    } catch (IOException e) {
      throw new AssertionError(e);
    }
  }

  /** Màn hình rộng 12 m, tâm cao 1,2 m bằng đúng tầm mắt ở hàng đầu, mép dưới chạm sàn. */
  private static LayoutConfig eyeLevelScreen() {
    return new LayoutConfig(
        1,
        VenueType.CINEMA,
        1.2,
        new Focus(0, 1.2, 0, 12, 2.4),
        List.of(new Section("MAIN", Shape.STRAIGHT, 1, 1, 6, 1.5, 0, 0.6, List.of(), 1.2)));
  }

  private static SeatPosition seat(String row, double x, double y, double z) {
    return new SeatPosition("MAIN", row, 1, x, y, z, 1);
  }

  private static List<SeatView> score(SeatPosition... seats) {
    return SeatScorer.score(eyeLevelScreen(), List.of(seats), CINEMA);
  }

  @Test
  void measuresSeatsByHandCalculatedGeometry() {
    // Cách màn hình 6 m, mỗi bên màn hình 6 m: hai tam giác vuông cân, mỗi bên 45 độ.
    SeatView centre = score(seat("A", 0, 0, 6)).getFirst();
    assertThat(centre.distance()).isEqualTo(6);
    assertThat(centre.horizontalAngle()).isEqualTo(90);
    assertThat(centre.offAxisAngle()).isZero();
    assertThat(centre.elevationAngle()).isZero();

    // Ngồi thẳng mép phải: mép phải ngay trước mặt, mép trái cách 12 m ngang, atan(12 / 6) = 63,4.
    SeatView right = score(seat("A", 6, 0, 6)).getFirst();
    assertThat(right.distance()).isEqualTo(8.49);
    assertThat(right.horizontalAngle()).isEqualTo(63.4);
    assertThat(right.offAxisAngle()).isEqualTo(45);

    SeatView left = score(seat("A", -6, 0, 6)).getFirst();
    assertThat(left.offAxisAngle()).isEqualTo(-45);

    // Mắt cao hơn tâm màn hình 6 m và cách 6 m: nhìn xuống 45 độ.
    assertThat(score(seat("A", 0, 6, 6)).getFirst().elevationAngle()).isEqualTo(-45);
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
    SeatView second = score(seat("A", 0, 0, 6), seat("B", 0, riser, 7.5)).getLast();

    assertThat(second.cValueMm()).isEqualTo(cValueMm);
    assertThat(second.scores().cValueMm()).isEqualTo(score);
  }

  @Test
  void firstRowOfEverySectionHasNobodyInFront() {
    List<SeatView> views =
        score(
            seat("A", 0, 0, 6),
            seat("B", 0, 0.3, 7.5),
            new SeatPosition("BALCONY", "A", 1, 0, 3, 12, 1));

    assertThat(views).extracting(SeatView::cValueMm).containsExactly(null, 0, null);
    assertThat(views).extracting(view -> view.scores().cValueMm()).containsExactly(100, 0, 100);
  }

  @Test
  void addsUpTheRealCinemaByHand() {
    LayoutConfig cinema = LayoutGeneratorTest.cinema(10, 15, 4, 11);
    List<SeatPosition> seats = LayoutGenerator.seats(cinema);
    List<SeatView> views = SeatScorer.score(cinema, seats, CINEMA);

    // B8: mắt (0; 1,5; 7,1), tâm màn hình (0; 3,2; 0).
    SeatView b8 = views.get(15 + 7);
    assertThat(b8)
        .isEqualTo(new SeatView(7.3, 78.8, 0, 13.5, 176, new SeatView.Scores(52, 100, 82, 81), 77));
    // 52 * 0,35 + 100 * 0,30 + 82 * 0,15 + 81 * 0,20 = 76,7
  }

  @Test
  void mirroredSeatsScoreTheSame() {
    for (int seatsPerRow : new int[] {14, 15}) {
      LayoutConfig cinema = LayoutGeneratorTest.cinema(10, seatsPerRow, 4, seatsPerRow - 4);
      List<SeatView> views = SeatScorer.score(cinema, LayoutGenerator.seats(cinema), CINEMA);
      for (int row = 0; row < 10; row++) {
        for (int i = 0; i < seatsPerRow; i++) {
          SeatView left = views.get(row * seatsPerRow + i);
          SeatView right = views.get(row * seatsPerRow + seatsPerRow - 1 - i);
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
      }
    }
  }

  @Test
  void scoresStayBetweenZeroAndHundredEvenInOddRooms() {
    for (double x : new double[] {-500, -3, 0, 3, 500}) {
      for (double y : new double[] {0, 5, 300}) {
        for (double z : new double[] {0.01, 6, 5000}) {
          for (SeatView view : score(seat("A", x, 0, z), seat("B", x, y, z + 0.6))) {
            var scores = view.scores();
            assertThat(
                    List.of(
                        scores.horizontalAngle(),
                        scores.offAxisAngle(),
                        scores.elevationAngle(),
                        scores.cValueMm(),
                        view.score()))
                .allMatch(score -> score >= 0 && score <= 100);
          }
        }
      }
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
            () -> new ScoringFormula("x", quarter, quarter, quarter, new Criterion(30, flat)))
        .hasMessageContaining("105");
    assertThatThrownBy(() -> new Criterion(25, List.of(new Point(5, 0), new Point(5, 9))))
        .hasMessageContaining("tăng dần");
    assertThatThrownBy(() -> new Criterion(101, flat)).hasMessageContaining("weight");
    assertThatThrownBy(() -> new Point(0, 101)).hasMessageContaining("0 đến 100");
  }
}
