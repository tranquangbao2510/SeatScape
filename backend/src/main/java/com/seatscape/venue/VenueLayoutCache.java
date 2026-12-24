package com.seatscape.venue;

import com.seatscape.cache.JsonCache;
import com.seatscape.cache.JsonCache.Versioned;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

/**
 * Sơ đồ khán phòng để trả qua API, dùng chung cho phòng và cho suất diễn. Sơ đồ nhà hát nặng gần
 * 700 KB mà hầu như không đổi, nên được nhớ sẵn. Hỏi phòng có vừa được lưu lại không thì chỉ đọc
 * một dòng trong database.
 */
@Service
public class VenueLayoutCache {

  private final VenueRepository venues;
  private final JsonCache<String> layouts;

  VenueLayoutCache(VenueRepository venues, JsonMapper json) {
    this.venues = venues;
    this.layouts = new JsonCache<>(json);
  }

  /**
   * @param acceptEncoding đầu mục {@code Accept-Encoding} của yêu cầu, có thể {@code null}
   * @return 404 nếu không có phòng này
   */
  public ResponseEntity<byte[]> respond(String code, String acceptEncoding) {
    return layouts.respond(
        code,
        venues.findRowVersion(code),
        key ->
            venues
                .findByCode(key)
                .map(venue -> new Versioned(venue.rowVersion(), VenueLayouts.toResponse(venue))),
        acceptEncoding);
  }
}
