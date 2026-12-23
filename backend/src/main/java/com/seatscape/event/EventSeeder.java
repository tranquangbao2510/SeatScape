package com.seatscape.event;

import com.seatscape.event.EventRepository.NamedEvent;
import com.seatscape.venue.VenueSeeder;
import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

/**
 * Dữ liệu mẫu. Mỗi lần backend khởi động, đọc các file {@code resources/events/*.json}, cập nhật sự
 * kiện và mở thêm các suất sắp tới theo lịch trong file. Suất đã có thì giữ nguyên.
 */
@Component
@Order(VenueSeeder.ORDER + 1)
class EventSeeder implements ApplicationRunner {

  private static final Logger log = LoggerFactory.getLogger(EventSeeder.class);
  private static final String EVENT_FILES = "classpath*:events/*.json";

  private final EventRepository events;
  private final JsonMapper json;

  EventSeeder(EventRepository events, JsonMapper json) {
    this.events = events;
    this.json =
        json.rebuild()
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT)
            .build();
  }

  @Override
  public void run(ApplicationArguments args) throws IOException {
    load(Instant.now(), new PathMatchingResourcePatternResolver().getResources(EVENT_FILES));
  }

  void load(Instant now, Resource... files) throws IOException {
    List<NamedEvent> loaded = new ArrayList<>();
    for (Resource file : files) {
      loaded.add(read(file));
    }
    events.saveAll(loaded, now);
    log.info("Loaded events {}", loaded.stream().map(NamedEvent::code).toList());
  }

  private NamedEvent read(Resource file) throws IOException {
    try (InputStream content = file.getInputStream()) {
      EventFile event = json.readValue(content, EventFile.class);
      return new NamedEvent(file.getFilename().replaceFirst("\\.json$", ""), event);
    } catch (JacksonException e) {
      throw new IllegalStateException(
          file.getFilename() + ": " + e.getOriginalMessage() + " tại " + e.getPathReference(), e);
    }
  }
}
