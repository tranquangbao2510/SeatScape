package com.seatscape.venue;

import java.io.IOException;
import java.io.InputStream;
import java.util.EnumMap;
import java.util.Locale;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

/** Mỗi loại khán phòng một công thức, ở {@code resources/scoring/<loại>.json}. */
@Component
class ScoringFormulas {

  private final Map<VenueType, ScoringFormula> formulas = new EnumMap<>(VenueType.class);

  ScoringFormulas(JsonMapper json) throws IOException {
    JsonMapper strict =
        json.rebuild()
            .enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
            .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT)
            .build();
    for (VenueType type : VenueType.values()) {
      String file = "scoring/" + type.name().toLowerCase(Locale.ROOT) + ".json";
      try (InputStream content = new ClassPathResource(file).getInputStream()) {
        ScoringFormula formula = strict.readValue(content, ScoringFormula.class);
        // Giao diện nói về màn hình hay sân khấu là dựa vào tiêu chí này.
        String size = type == VenueType.CINEMA ? "horizontalAngle" : "distance";
        if ((type == VenueType.CINEMA) != (formula.horizontalAngle() != null)) {
          throw new IllegalStateException(file + ": phải chấm " + size);
        }
        formulas.put(type, formula);
      } catch (JacksonException e) {
        throw new IllegalStateException(file + ": " + e.getOriginalMessage(), e);
      }
    }
  }

  ScoringFormula forType(VenueType type) {
    return formulas.get(type);
  }
}
