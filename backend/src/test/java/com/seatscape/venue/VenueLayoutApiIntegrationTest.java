package com.seatscape.venue;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.seatscape.TestDatabase;
import com.seatscape.venue.VenueRepository.Seat;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestDatabase.class)
@Transactional
class VenueLayoutApiIntegrationTest {

  @Autowired MockMvcTester mvc;
  @Autowired VenueRepository venues;
  @Autowired VenueSeeder seeder;
  @Autowired JdbcClient jdbc;

  @Test
  void returnsTheCinemaLoadedAtStartup() {
    var response = mvc.get().uri("/api/venues/cinema-01/layout").exchange();

    assertThat(response).hasStatusOk();
    var body = assertThat(response).bodyJson();
    body.extractingPath("$.type").isEqualTo("CINEMA");
    body.extractingPath("$.focus.width").isEqualTo(12.0);
    body.extractingPath("$.sections").asArray().hasSize(1);
    body.extractingPath("$.sections[0].code").isEqualTo("MAIN");
    body.extractingPath("$.sections[0].seatType").isEqualTo("ROCKER");
    body.extractingPath("$.seats.length()").isEqualTo(150);
    body.extractingPath("$.tiers.length()").isEqualTo(10);
    body.extractingPath("$.seats[0].row").isEqualTo("A");
    body.extractingPath("$.seats[0].number").isEqualTo(1);
    body.extractingPath("$.seats[149].row").isEqualTo("J");
    body.extractingPath("$.seats[149].segment").isEqualTo(3);
    body.extractingPath("$.formulaVersion").isEqualTo("cinema-2");
    body.extractingPath("$.seats[22].view.score").isEqualTo(86);
    body.extractingPath("$.seats[22].view.scores.horizontalAngle").isEqualTo(65);
    body.extractingPath("$.seats[22].view.cValueMm").isEqualTo(367);
    body.extractingPath("$.seats[7].view.cValueMm").isNull();
  }

  @Test
  void returnsTheConcertHallLoadedAtStartup() {
    var response = mvc.get().uri("/api/venues/concert-01/layout").exchange();

    assertThat(response).hasStatusOk();
    var body = assertThat(response).bodyJson();
    body.extractingPath("$.type").isEqualTo("CONCERT");
    body.extractingPath("$.stage.height").isEqualTo(1.5);
    body.extractingPath("$.sections[*].code").asArray().containsExactly("Sàn", "Tầng 1", "Tầng 2");
    body.extractingPath("$.sections[*].seatType").asArray().containsOnly("ARENA");
    body.extractingPath("$.formulaVersion").isEqualTo("concert-2");
    body.extractingPath("$.tiers.length()").isEqualTo(32);
    body.extractingPath("$.tiers[0].shape").isEqualTo("STRAIGHT");
    body.extractingPath("$.tiers[31].shape").isEqualTo("ARC");
    body.extractingPath("$.seats[0].section").isEqualTo("Sàn");
    body.extractingPath("$.seats[0].yaw").isEqualTo(0.0);
    body.extractingPath("$.seats[0].view.scores.horizontalAngle").isNull();

    List<Seat> seats = venues.findByCode("concert-01").orElseThrow().seats();
    assertThat(seats).hasSizeBetween(1900, 2100);
    assertThat(seats.getLast().section()).isEqualTo("Tầng 2");
    assertThat(seats.getLast().yaw()).isBetween(60.0, 70.0);
  }

  @Test
  void rejectsAFileWhoseSectionsOverlap() {
    assertThatThrownBy(() ->
            seeder.load(
                fileReplacing("concert-01", "\"firstRowRadius\": 25", "\"firstRowRadius\": 14")))
        .hasMessageContaining("concert-01.json")
        .hasMessageContaining("chồng lên nhau");
  }

  @Test
  void unknownVenueIsNotFound() {
    assertThat(mvc.get().uri("/api/venues/nope/layout")).hasStatus(404);
  }

  @Test
  void changingRowsInTheFileChangesTheRoomButKeepsTheIdsOfTheOtherSeats() throws Exception {
    List<Seat> tenRows = seats();

    seeder.load(cinemaFileReplacing("\"rows\": 10", "\"rows\": 12"));
    assertThat(seats()).hasSize(180).startsWith(tenRows.toArray(Seat[]::new));
    assertThatApiReturns(12, 180, "L");

    seeder.load(cinemaFileReplacing("\"rows\": 10", "\"rows\": 9"));
    assertThat(seats()).isEqualTo(tenRows.subList(0, 135));
    assertThatApiReturns(9, 135, "I");
  }

  @Test
  void raisingTheRowsInTheFileScoresTheSeatsAgain() throws Exception {
    seeder.load(cinemaFileReplacing("\"riserHeight\": 0.5", "\"riserHeight\": 0"));

    SeatView flat = seats().get(22).view();
    // Sàn phẳng: C = 7,2 * 0,5 / 8,3 - 0,5 = -0,066 m, bị che.
    assertThat(flat.cValueMm()).isEqualTo(-66);
    assertThat(flat.scores().cValueMm()).isZero();
  }

  @Test
  void reportsTheFormulaThatProducedTheStoredScores() {
    jdbc.sql("UPDATE seat_views SET formula_version = 'cinema-0'").update();

    assertThat(mvc.get().uri("/api/venues/cinema-01/layout"))
        .bodyJson()
        .extractingPath("$.formulaVersion")
        .isEqualTo("cinema-0");
  }

  @Test
  void loadingTheSameFileAgainChangesNothing() throws Exception {
    List<Seat> before = seats();

    seeder.load(new ClassPathResource("venues/cinema-01.json"));

    assertThat(seats()).isEqualTo(before);
  }

  @Test
  void oneBrokenFileStopsTheWholeLoad() {
    List<Seat> before = seats();

    assertThatThrownBy(() ->
            seeder.load(
                cinemaFileReplacing("\"rows\": 10", "\"rows\": 12"),
                cinemaFileReplacing("\"rows\": 10", "\"rows\": 0")))
        .hasMessageContaining("rows");
    assertThat(seats()).isEqualTo(before);
  }

  /** Bản đầu cho ghế cách nhau từ 0,4 m, nay ghế rạp phải từ 0,6 m. */
  @Test
  void anOldInvalidLayoutDoesNotStopTheRoomFromBecomingEditable() throws Exception {
    jdbc.sql(
            """
            UPDATE venues
            SET layout_config = jsonb_set(layout_config, '{sections,0,seatSpacing}', '0.5')
            WHERE code = 'cinema-01'
            """)
        .update();

    seeder.load(cinemaFileReplacing("\"layout\":", "\"prices\": {\"MAIN\": 90000}, \"layout\":"));

    assertThat(venues.findEditable("cinema-01")).isPresent();
  }

  @Test
  void rejectsMissingAndMisspelledSettings() throws Exception {
    assertThatThrownBy(() -> seeder.load(cinemaFileReplacing("\"rows\": 10,", "")))
        .hasMessageContaining("cinema-01.json")
        .hasMessageContaining("rows");
    assertThatThrownBy(() -> seeder.load(cinemaFileReplacing("aislesAfterSeat", "aisleAfterSeats")))
        .hasMessageContaining("aisleAfterSeats");
    assertThatThrownBy(() -> seeder.load(cinemaFileReplacing("\"rows\": 10", "\"rows\": 10.9")))
        .hasMessageContaining("rows");
  }

  private List<Seat> seats() {
    return venues.findByCode("cinema-01").orElseThrow().seats();
  }

  private void assertThatApiReturns(int tiers, int seats, String lastRow) {
    var body = assertThat(mvc.get().uri("/api/venues/cinema-01/layout")).bodyJson();
    body.extractingPath("$.tiers.length()").isEqualTo(tiers);
    body.extractingPath("$.seats.length()").isEqualTo(seats);
    body.extractingPath("$.seats[%d].row".formatted(seats - 1)).isEqualTo(lastRow);
  }

  private static Resource cinemaFileReplacing(String target, String replacement)
      throws IOException {
    return fileReplacing("cinema-01", target, replacement);
  }

  private static Resource fileReplacing(String venue, String target, String replacement)
      throws IOException {
    String original =
        new ClassPathResource("venues/" + venue + ".json")
            .getContentAsString(StandardCharsets.UTF_8);
    assertThat(original).contains(target);
    byte[] content = original.replace(target, replacement).getBytes(StandardCharsets.UTF_8);
    return new ByteArrayResource(content) {
      @Override
      public String getFilename() {
        return venue + ".json";
      }
    };
  }
}
