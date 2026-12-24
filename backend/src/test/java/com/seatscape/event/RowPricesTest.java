package com.seatscape.event;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.seatscape.event.EventFile.Price;
import com.seatscape.event.RowPrices.RowPrice;
import com.seatscape.event.RowPrices.SeatRow;
import java.util.List;
import org.junit.jupiter.api.Test;

class RowPricesTest {

  private static final List<SeatRow> ROWS =
      List.of(new SeatRow("Sàn", "A"), new SeatRow("Sàn", "B"), new SeatRow("Tầng 1", "A"));

  private static final Price FLOOR = new Price("Sàn", null, 900L);
  private static final Price BALCONY = new Price("Tầng 1", null, 400L);

  @Test
  void aRowPriceWinsOverTheSectionPriceInAnyOrder() {
    var rowA = new Price("Sàn", List.of("A"), 1500L);
    var expected =
        List.of(
            new RowPrice("Sàn", "A", 1500),
            new RowPrice("Sàn", "B", 900),
            new RowPrice("Tầng 1", "A", 400));

    assertThat(RowPrices.resolve(ROWS, List.of(FLOOR, rowA, BALCONY))).isEqualTo(expected);
    assertThat(RowPrices.resolve(ROWS, List.of(BALCONY, rowA, FLOOR))).isEqualTo(expected);
  }

  @Test
  void everyRowNeedsAPrice() {
    assertThatThrownBy(() -> RowPrices.resolve(ROWS, List.of(FLOOR)))
        .hasMessage("khu Tầng 1 hàng A chưa có giá");
  }

  @Test
  void rejectsPricesForPlacesThatDoNotExist() {
    assertThatThrownBy(
            () -> RowPrices.resolve(ROWS, List.of(FLOOR, BALCONY, new Price("Tầng 9", null, 1L))))
        .hasMessageContaining("Tầng 9");
    assertThatThrownBy(() ->
            RowPrices.resolve(ROWS, List.of(FLOOR, BALCONY, new Price("Sàn", List.of("Z"), 1L))))
        .hasMessageContaining("hàng Z");
  }

  @Test
  void rejectsTwoPricesForTheSamePlace() {
    assertThatThrownBy(() -> RowPrices.resolve(ROWS, List.of(FLOOR, FLOOR, BALCONY)))
        .hasMessageContaining("hai giá");
    assertThatThrownBy(() ->
            RowPrices.resolve(
                ROWS, List.of(FLOOR, BALCONY, new Price("Sàn", List.of("A", "A"), 1L))))
        .hasMessageContaining("hai giá");
  }

  @Test
  void summarizingIsTheOppositeOfResolving() {
    var rowA = new Price("Sàn", List.of("A"), 1500L);
    var rows =
        List.of(
            new SeatRow("Sàn", "A"),
            new SeatRow("Sàn", "B"),
            new SeatRow("Sàn", "C"),
            new SeatRow("Tầng 1", "A"));

    assertThat(RowPrices.summarize(RowPrices.resolve(rows, List.of(BALCONY, rowA, FLOOR))))
        .containsExactly(FLOOR, rowA, BALCONY);
  }

  @Test
  void ownPricesSurviveChangesOfTheRoom() {
    var rowA = new Price("Sàn", List.of("A"), 1500L);
    var gone = new Price("VIP", null, 5000L);
    var rows = List.of(new SeatRow("Sàn", "A"), new SeatRow("Sàn", "Z"), new SeatRow("Mới", "A"));

    // Khu mới: theo giá của sân, sân không có giá thì theo giá cao nhất của suất.
    var plan = List.of(new Price("Mới", null, 100L));
    assertThat(RowPrices.follow(rows, List.of(gone, FLOOR, rowA), plan))
        .extracting(RowPrice::price)
        .containsExactly(1500L, 900L, 100L);
    assertThat(RowPrices.follow(rows, List.of(gone, FLOOR, rowA), List.of()))
        .extracting(RowPrice::price)
        .containsExactly(1500L, 900L, 5000L);
  }
}
