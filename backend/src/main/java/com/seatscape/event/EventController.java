package com.seatscape.event;

import com.seatscape.event.EventRepository.AdminSession;
import com.seatscape.event.EventRepository.EventDetail;
import com.seatscape.event.EventRepository.EventSummary;
import com.seatscape.event.EventRepository.SessionDetail;
import com.seatscape.venue.VenueLayoutCache;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

@RestController
class EventController {

  private final EventRepository events;
  private final VenueLayoutCache layouts;
  private final PriceCache prices;

  EventController(EventRepository events, VenueLayoutCache layouts, PriceCache prices) {
    this.events = events;
    this.layouts = layouts;
    this.prices = prices;
  }

  @GetMapping("/api/events")
  List<EventSummary> events() {
    return events.findUpcoming();
  }

  @GetMapping("/api/events/{id}")
  ResponseEntity<EventDetail> event(@PathVariable long id) {
    return ResponseEntity.of(events.findById(id));
  }

  @GetMapping("/api/sessions/{id}")
  ResponseEntity<SessionDetail> session(@PathVariable long id) {
    return ResponseEntity.of(events.findSession(id));
  }

  /**
   * Hình phòng, vị trí và điểm của ghế. Cùng với {@link #prices} là phần ít đổi, trang web chỉ tải
   * một lần. Ghế nào còn trống thì hỏi lại liên tục, ở {@link HoldController}.
   */
  @GetMapping("/api/sessions/{id}/layout")
  ResponseEntity<byte[]> layout(
      @PathVariable long id,
      @RequestHeader(name = HttpHeaders.ACCEPT_ENCODING, required = false) String acceptEncoding) {
    return events
        .findVenueCode(id)
        .map(code -> layouts.respond(code, acceptEncoding))
        .orElseGet(() -> ResponseEntity.notFound().build());
  }

  @GetMapping("/api/sessions/{id}/prices")
  ResponseEntity<byte[]> prices(
      @PathVariable long id,
      @RequestHeader(name = HttpHeaders.ACCEPT_ENCODING, required = false) String acceptEncoding) {
    return prices.respond(id, acceptEncoding);
  }

  @GetMapping("/api/admin/sessions")
  List<AdminSession> sessionsForAdmin() {
    return events.findForAdmin();
  }
}
