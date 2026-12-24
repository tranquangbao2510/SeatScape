package com.seatscape.event;

import com.seatscape.cache.JsonCache;
import com.seatscape.cache.JsonCache.Versioned;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

/** Bảng giá của từng suất để trả qua API. Chỉ giá được nhớ sẵn, ghế nào còn trống thì không. */
@Service
class PriceCache {

  private final EventRepository events;
  private final JsonCache<Long> prices;

  PriceCache(EventRepository events, JsonMapper json) {
    this.events = events;
    this.prices = new JsonCache<>(json);
  }

  /**
   * @param acceptEncoding đầu mục {@code Accept-Encoding} của yêu cầu, có thể {@code null}
   * @return 404 nếu không có suất này
   */
  ResponseEntity<byte[]> respond(long sessionId, String acceptEncoding) {
    return prices.respond(
        sessionId,
        events.findPriceMark(sessionId),
        id -> events.findPriceList(id).map(list -> new Versioned(list.mark(), list.seats())),
        acceptEncoding);
  }
}
