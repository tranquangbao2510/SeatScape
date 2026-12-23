package com.seatscape.venue;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.seatscape.venue.LayoutConfig.Focus;
import com.seatscape.venue.LayoutConfig.Section;
import com.seatscape.venue.LayoutConfig.Shape;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class LayoutGeneratorTest {

  static LayoutConfig cinema(int rows, int seatsPerRow, Integer... aislesAfterSeat) {
    return new LayoutConfig(
        1,
        VenueType.CINEMA,
        1.2,
        new Focus(0, 3.2, 0, 12, 5),
        List.of(section("MAIN", rows, seatsPerRow, aislesAfterSeat)));
  }

  private static Section section(String code, int rows, int seatsPerRow, Integer... aisles) {
    return new Section(
        code, Shape.STRAIGHT, rows, seatsPerRow, 6, 1.1, 0.3, 0.6, List.of(aisles), 1.2);
  }

  @Test
  void placesSeatsByHandCalculatedCoordinates() {
    List<SeatPosition> seats = LayoutGenerator.seats(cinema(2, 4, 2));

    // Hàng rộng 3 khoảng ghế 0,6 m và một lối đi 1,2 m, tổng 3 m, nên ghế ngoài cùng ở ±1,5 m.
    assertThat(seats)
        .containsExactly(
            new SeatPosition("MAIN", "A", 1, -1.5, 0, 6, 1),
            new SeatPosition("MAIN", "A", 2, -0.9, 0, 6, 1),
            new SeatPosition("MAIN", "A", 3, 0.9, 0, 6, 2),
            new SeatPosition("MAIN", "A", 4, 1.5, 0, 6, 2),
            new SeatPosition("MAIN", "B", 1, -1.5, 0.3, 7.1, 1),
            new SeatPosition("MAIN", "B", 2, -0.9, 0.3, 7.1, 1),
            new SeatPosition("MAIN", "B", 3, 0.9, 0.3, 7.1, 2),
            new SeatPosition("MAIN", "B", 4, 1.5, 0.3, 7.1, 2));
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
    List<Tier> tiers = LayoutGenerator.tiers(config);

    assertThat(tiers).extracting(Tier::y).containsExactly(0.0, 0.3, 0.6);
    assertThat(tiers.get(1).frontZ()).isEqualTo(tiers.get(0).backZ());
    assertThat(tiers.get(2).frontZ()).isEqualTo(tiers.get(1).backZ());
    assertThat(tiers.get(0).aisles()).containsExactly(new Tier.Aisle(0, 1.2));
    for (SeatPosition seat : LayoutGenerator.seats(config)) {
      Tier tier = tiers.stream().filter(t -> t.row().equals(seat.row())).findFirst().orElseThrow();
      assertThat(seat.z()).isBetween(tier.frontZ(), tier.backZ());
      assertThat(seat.y()).isEqualTo(tier.y());
    }
  }

  @ParameterizedTest
  @CsvSource({"0, A", "25, Z", "26, AA", "51, AZ", "52, BA", "701, ZZ", "702, AAA"})
  void labelsRowsLikeSpreadsheetColumns(int index, String label) {
    assertThat(LayoutGenerator.rowLabel(index)).isEqualTo(label);
  }

  @Test
  void rejectsInvalidConfigs() {
    assertThatThrownBy(() -> cinema(0, 15)).hasMessageContaining("rows");
    assertThatThrownBy(() -> cinema(10, 15, 11, 4)).hasMessageContaining("aislesAfterSeat");
    assertThatThrownBy(() -> cinema(10, 15, 15)).hasMessageContaining("aislesAfterSeat");
    Section section = section("MAIN", 1, 1);
    assertThatThrownBy(() ->
            new LayoutConfig(
                1, VenueType.CINEMA, 1.2, new Focus(0, 3.2, 0, 12, 5), List.of(section, section)))
        .hasMessageContaining("trùng mã");
    assertThatThrownBy(() ->
            new LayoutConfig(
                1, VenueType.CINEMA, 1.2, new Focus(0, 3.2, 6, 12, 5), List.of(section)))
        .hasMessageContaining("focus.z");
  }
}
