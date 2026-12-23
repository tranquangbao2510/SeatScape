package com.seatscape.venue;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

/**
 * Mỗi lần backend khởi động, đọc các file {@code resources/venues/*.json} và cập nhật database
 * theo. Tên file là mã khán phòng. File sai thì backend dừng lại, không chạy với dữ liệu cũ.
 */
@Component
class VenueSeeder implements ApplicationRunner {

  private static final Logger log = LoggerFactory.getLogger(VenueSeeder.class);
  private static final String VENUE_FILES = "classpath*:venues/*.json";

  private final VenueRepository venues;
  private final JsonMapper json;

  VenueSeeder(VenueRepository venues, JsonMapper json) {
    this.venues = venues;
    // Gõ nhầm tên thông số hoặc gõ "10.9 hàng" thì phải báo lỗi, không được lặng lẽ bỏ qua.
    this.json =
        json.rebuild()
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT)
            .build();
  }

  private record VenueFile(String name, LayoutConfig layout) {}

  private record NamedVenue(String code, VenueFile content) {}

  @Override
  public void run(ApplicationArguments args) throws IOException {
    load(new PathMatchingResourcePatternResolver().getResources(VENUE_FILES));
  }

  /** Đọc hết các file trước rồi mới ghi, để một file sai không làm dữ liệu bị cập nhật dở dang. */
  void load(Resource... files) throws IOException {
    List<NamedVenue> loaded = new ArrayList<>();
    for (Resource file : files) {
      loaded.add(read(file));
    }
    for (NamedVenue venue : loaded) {
      venues.save(venue.code(), venue.content().name(), venue.content().layout());
      log.info("Loaded venue {}", venue.code());
    }
  }

  private NamedVenue read(Resource file) throws IOException {
    try (InputStream content = file.getInputStream()) {
      VenueFile venue = json.readValue(content, VenueFile.class);
      if (venue.name() == null || venue.name().isBlank() || venue.layout() == null) {
        throw new IllegalStateException(file.getFilename() + ": thiếu name hoặc layout");
      }
      LayoutGenerator.requireNoOverlap(venue.layout());
      return new NamedVenue(file.getFilename().replaceFirst("\\.json$", ""), venue);
    } catch (IllegalArgumentException e) {
      throw new IllegalStateException(file.getFilename() + ": " + e.getMessage(), e);
    } catch (JacksonException e) {
      throw new IllegalStateException(
          file.getFilename() + ": " + e.getOriginalMessage() + " tại " + e.getPathReference(), e);
    }
  }
}
