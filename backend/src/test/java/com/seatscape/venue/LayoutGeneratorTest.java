package com.seatscape.venue;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.within;

import com.seatscape.venue.LayoutConfig.ArcSection;
import com.seatscape.venue.LayoutConfig.Focus;
import com.seatscape.venue.LayoutConfig.Section;
import com.seatscape.venue.LayoutConfig.Stage;
import com.seatscape.venue.LayoutConfig.StraightSection;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class LayoutGeneratorTest {

  static LayoutConfig cinema(int rows, int seatsPerRow, Integer... aislesAfterSeat) {
    return new LayoutConfig(
        1,
        VenueType.CINEMA,
        false,
        1.2,
        new Focus(0, 3.2, 0, 12, 5),
        null,
        List.of(section("MAIN", rows, seatsPerRow, aislesAfterSeat)));
  }

  private static Section section(String code, int rows, int seatsPerRow, Integer... aisles) {
    return new StraightSection(
        code,
        SeatType.ROCKER,
        rows,
        seatsPerRow,
        0,
        6,
        0,
        1.1,
        0.3,
        0.6,
        List.of(aisles),
        1.2,
        RowEnds.OPEN);
  }

  static LayoutConfig concert(Section... sections) {
    return new LayoutConfig(
        1,
        VenueType.CONCERT,
        false,
        1.2,
        new Focus(0, 2.5, -2, 14, 2),
        new Stage(18, 10, 1.5),
        List.of(sections));
  }

  /** Nửa vòng tròn chia hai múi. */
  private static ArcSection halfCircle(String code, int rows, double radius) {
    return new ArcSection(
        code, SeatType.ROCKER, rows, 2, radius, 1, 0.5, 180, 2, 1, 1, RowEnds.OPEN);
  }

  @Test
  void placesSeatsByHandCalculatedCoordinates() {
    List<SeatPosition> seats = LayoutGenerator.seats(cinema(2, 4, 2));

    // Hàng rộng 3 khoảng ghế 0,6 m và một lối đi 1,2 m, tổng 3 m, nên ghế ngoài cùng ở ±1,5 m.
    assertThat(seats)
        .containsExactly(
            new SeatPosition("MAIN", "A", 1, -1.5, 0, 6, 0, 1),
            new SeatPosition("MAIN", "A", 2, -0.9, 0, 6, 0, 1),
            new SeatPosition("MAIN", "A", 3, 0.9, 0, 6, 0, 2),
            new SeatPosition("MAIN", "A", 4, 1.5, 0, 6, 0, 2),
            new SeatPosition("MAIN", "B", 1, -1.5, 0.3, 7.1, 0, 1),
            new SeatPosition("MAIN", "B", 2, -0.9, 0.3, 7.1, 0, 1),
            new SeatPosition("MAIN", "B", 3, 0.9, 0.3, 7.1, 0, 2),
            new SeatPosition("MAIN", "B", 4, 1.5, 0.3, 7.1, 0, 2));
  }

  @Test
  void addingRowsKeepsTheExistingSeatsAndAppendsNewOnes() {
    List<SeatPosition> ten = LayoutGenerator.seats(cinema(10, 15, 4, 11));
    List<SeatPosition> twelve = LayoutGenerator.seats(cinema(12, 15, 4, 11));

    assertThat(ten).hasSize(150);
    assertThat(twelve).hasSize(180).startsWith(ten.toArray(SeatPosition[]::new));
    assertThat(twelve.getLast().row()).isEqualTo("L");
  }

  @Test
  void sameConfigGivesTheSameResult() {
    assertThat(LayoutGenerator.seats(cinema(10, 15, 4, 11)))
        .isEqualTo(LayoutGenerator.seats(cinema(10, 15, 4, 11)));
    assertThat(LayoutGenerator.tiers(cinema(10, 15, 4, 11)))
        .isEqualTo(LayoutGenerator.tiers(cinema(10, 15, 4, 11)));
  }

  @Test
  void seatCodesAreUniqueEvenPastRowZ() {
    List<SeatPosition> seats = LayoutGenerator.seats(cinema(100, 20));

    assertThat(seats).hasSize(2000);
    assertThat(seats.stream().map(seat -> seat.section() + seat.row() + "-" + seat.number()))
        .doesNotHaveDuplicates();
  }

  @Test
  void rowsAreSymmetricAroundTheCentre() {
    List<SeatPosition> row = LayoutGenerator.seats(cinema(1, 15, 4, 11));

    for (int i = 0; i < row.size(); i++) {
      assertThat(row.get(i).x()).isEqualTo(-row.get(row.size() - 1 - i).x() + 0.0);
    }
  }

  @Test
  void tiersTouchEachOtherAndCarryTheirSeats() {
    LayoutConfig config = cinema(3, 4, 2);
    List<Tier.Straight> tiers =
        LayoutGenerator.tiers(config).stream().map(Tier.Straight.class::cast).toList();

    assertThat(tiers).extracting(Tier.Straight::y).containsExactly(0.0, 0.3, 0.6);
    assertThat(tiers.get(1).frontZ()).isEqualTo(tiers.get(0).backZ());
    assertThat(tiers.get(2).frontZ()).isEqualTo(tiers.get(1).backZ());
    assertThat(tiers.get(0).aisles()).containsExactly(new Tier.Straight.Aisle(0, 1.2));
    for (SeatPosition seat : LayoutGenerator.seats(config)) {
      Tier.Straight tier =
          tiers.stream().filter(t -> t.row().equals(seat.row())).findFirst().orElseThrow();
      assertThat(seat.z()).isBetween(tier.frontZ(), tier.backZ());
      assertThat(seat.y()).isEqualTo(tier.y());
    }
  }

  @Test
  void placesCurvedSeatsByHandCalculatedCoordinates() {
    // Bán kính 4, mỗi múi 90 độ dài 2 * pi = 6,28 m. Trừ lối đi 1 m còn 5,28 m, vừa 5 ghế. Ghế giữa
    // múi nằm ở đúng 45 độ, tức là cách đều hai trục: 4 / căn 2 = 2,828.
    List<SeatPosition> seats = LayoutGenerator.seats(concert(halfCircle("Vòng", 2, 4)));
    List<SeatPosition> first = seats.stream().filter(seat -> seat.row().equals("A")).toList();

    assertThat(first).hasSize(10);
    assertThat(first.get(2)).isEqualTo(new SeatPosition("Vòng", "A", 3, -2.828, 2, 2.828, -45, 1));
    assertThat(first.get(7)).isEqualTo(new SeatPosition("Vòng", "A", 8, 2.828, 2, 2.828, 45, 2));
    // Bán kính 5: 7,85 - 1 = 6,85 m, vừa 6 ghế mỗi múi. Hàng sau cao hơn 0,5 m.
    assertThat(seats).hasSize(10 + 12);
    assertThat(seats.getLast().y()).isEqualTo(2.5);
    assertThat(seats.getLast().number()).isEqualTo(12);
  }

  @Test
  void curvedRowsAreSymmetricAndFaceTheStage() {
    for (SeatRow row : LayoutGenerator.rows(concert(halfCircle("Vòng", 5, 9)))) {
      List<SeatPosition> seats = row.seats();
      for (int i = 0; i < seats.size(); i++) {
        SeatPosition seat = seats.get(i);
        SeatPosition mirrored = seats.get(seats.size() - 1 - i);
        assertThat(seat.x()).isEqualTo(-mirrored.x() + 0.0);
        assertThat(seat.z()).isEqualTo(mirrored.z());
        assertThat(seat.yaw()).isEqualTo(-mirrored.yaw() + 0.0);
        // Đi thẳng theo hướng ghế một đoạn bằng bán kính thì tới đúng điểm (0, 0).
        double yaw = Math.toRadians(seat.yaw());
        double radius = 9 + row.index();
        assertThat(seat.x() - radius * Math.sin(yaw)).isCloseTo(0, within(0.002));
        assertThat(seat.z() - radius * Math.cos(yaw)).isCloseTo(0, within(0.002));
      }
    }
  }

  @Test
  void curvedTiersTouchEachOtherAndHaveAislesBetweenBlocks() {
    var section =
        new ArcSection("Vòng", SeatType.ROCKER, 2, 0, 10, 1, 0.5, 120, 3, 0.6, 1.2, RowEnds.OPEN);
    List<Tier> tiers = LayoutGenerator.tiers(concert(section));

    assertThat(tiers)
        .containsExactly(
            new Tier.Arc("Vòng", "A", 0, 9.4, 10.4, 60, List.of(-20.0, 20.0), 1.2),
            new Tier.Arc("Vòng", "B", 0.5, 10.4, 11.4, 60, List.of(-20.0, 20.0), 1.2));
  }

  @Test
  void rejectsSectionsThatShareTheSameSpace() {
    LayoutConfig apart = concert(section("Sàn", 3, 4), halfCircle("Tầng 1", 2, 12));
    LayoutConfig stacked = concert(section("Sàn", 3, 4), section("Tầng 1", 2, 4));

    assertThatCode(() -> LayoutGenerator.requireNoOverlap(apart)).doesNotThrowAnyException();
    assertThatThrownBy(() -> LayoutGenerator.requireNoOverlap(stacked))
        .hasMessageContaining("Sàn")
        .hasMessageContaining("Tầng 1");

    // Hàng của khu này nằm xen giữa hai hàng của khu kia.
    var interleaved =
        new StraightSection(
            "Tầng 1", SeatType.ROCKER, 2, 4, 0, 6.55, 0, 1.1, 0, 0.6, List.of(), 1.2, RowEnds.OPEN);
    assertThatThrownBy(
            () -> LayoutGenerator.requireNoOverlap(concert(section("Sàn", 3, 4), interleaved)))
        .hasMessageContaining("chồng lên nhau");
  }

  @ParameterizedTest
  @CsvSource({
    // Ghế khu sau nằm chéo giữa hai ghế cách nhau 0,8 m, tâm cách tâm 0,602 m nhưng nệm vẫn đè.
    "2, 0.8, 6.45, true",
    // Ngay sau lưng và vừa đủ chỗ để chân.
    "1, 0.8, 6.6, false",
    "1, 0.8, 6.59, true",
  })
  void leavesEverySeatItsOwnSpace(int seats, double spacing, double backZ, boolean overlaps) {
    var front =
        new StraightSection(
            "Trước",
            SeatType.ROCKER,
            1,
            seats,
            0,
            6,
            0,
            1,
            0,
            spacing,
            List.of(),
            1.2,
            RowEnds.OPEN);
    var back =
        new StraightSection(
            "Sau", SeatType.ROCKER, 1, 1, 0, backZ, 0, 1, 0, 0.6, List.of(), 1.2, RowEnds.OPEN);
    var check = assertThatCode(() -> LayoutGenerator.requireNoOverlap(concert(front, back)));
    if (overlaps) {
      check.hasMessageContaining("chồng lên nhau");
    } else {
      check.doesNotThrowAnyException();
    }
  }

  @ParameterizedTest
  @CsvSource({"0, A", "25, Z", "26, AA", "51, AZ", "52, BA", "701, ZZ", "702, AAA"})
  void labelsRowsLikeSpreadsheetColumns(int index, String label) {
    assertThat(SeatRow.label(index)).isEqualTo(label);
  }

  @Test
  void rejectsInvalidConfigs() {
    assertThatThrownBy(() -> cinema(0, 15)).hasMessageContaining("rows");
    assertThatThrownBy(() -> cinema(10, 15, 11, 4)).hasMessageContaining("aislesAfterSeat");
    assertThatThrownBy(() -> cinema(10, 15, 15)).hasMessageContaining("aislesAfterSeat");
    Section section = section("MAIN", 1, 1);
    Focus screen = new Focus(0, 3.2, 0, 12, 5);
    assertThatThrownBy(() -> cinemaWith(screen, null, section("P", 1, 1), section("P", 1, 1)))
        .hasMessageContaining("trùng tên");
    assertThatThrownBy(() -> cinemaWith(screen, null, section, section("P", 1, 1)))
        .hasMessageContaining("MAIN");
    assertThatThrownBy(() -> cinemaWith(new Focus(0, 3.2, 6, 12, 5), null, section))
        .hasMessageContaining("focus.z");
    assertThatThrownBy(() -> cinemaWith(screen, new Stage(18, 10, 1), section))
        .hasMessageContaining("stage");
    // Múi 90 độ ở bán kính 1 chỉ dài 1,57 m, không đủ một ghế 1 m và lối đi 1 m.
    assertThatThrownBy(() -> halfCircle("Vòng", 1, 1)).hasMessageContaining("múi");
    assertThatThrownBy(() ->
            new ArcSection("Vòng", SeatType.ROCKER, 1, 0, 9, 1, 0, 181, 1, 0.6, 1, RowEnds.OPEN))
        .hasMessageContaining("sweepDegrees");
    assertThatThrownBy(() ->
            new ArcSection("Vòng", SeatType.ROCKER, 1, 0, 90, 1, 0, 180, 1, 0.6, 1, RowEnds.OPEN))
        .hasMessageContaining("hàng cuối");
  }

  @Test
  void keepsSeatsFarEnoughApartForTheirModel() {
    assertThatCode(() -> rowOf(SeatType.FOLDING, 0.5)).doesNotThrowAnyException();
    assertThatThrownBy(() -> rowOf(SeatType.ROCKER, 0.5)).hasMessageContaining("seatSpacing");
    assertThatThrownBy(() -> rowOf(SeatType.ARENA, 0.59)).hasMessageContaining("seatSpacing");
    assertThatThrownBy(() -> rowOf(null, 0.6)).hasMessageContaining("seatType");
  }

  private static Section rowOf(SeatType seatType, double spacing) {
    return new StraightSection(
        "Sàn", seatType, 1, 4, 0, 6, 0, 1, 0, spacing, List.of(), 1.2, RowEnds.OPEN);
  }

  private static LayoutConfig cinemaWith(Focus focus, Stage stage, Section... sections) {
    return new LayoutConfig(1, VenueType.CINEMA, false, 1.2, focus, stage, List.of(sections));
  }

  @Test
  void aSectionCanStandToOneSide() {
    Section left = foldingAt("Trái", -5);
    Section right = foldingAt("Phải", 5);
    List<SeatPosition> seats = LayoutGenerator.seats(concert(left, right));

    assertThat(seats).extracting(SeatPosition::x).containsExactly(-6.0, -4.0, 4.0, 6.0);
    assertThat(LayoutGenerator.tiers(concert(left, right)))
        .extracting(tier -> ((Tier.Straight) tier).leftX())
        .containsExactly(-6.25, 3.75);
    // Người ngồi bên trái không che người ngồi bên phải: tia nhìn của ai cũng không cắt khu kia.
    assertThat(SeatRow.of(left, 0).crossings(new SeatRow.Point(6, 9), new SeatRow.Point(0, -2)))
        .isEmpty();
  }

  /** Một hàng hai ghế, cách nhau hai mét. */
  private static Section foldingAt(String code, double centerX) {
    return new StraightSection(
        code, SeatType.FOLDING, 1, 2, 0, 6, centerX, 1, 0, 0.5, List.of(1), 1.5, RowEnds.OPEN);
  }
}
