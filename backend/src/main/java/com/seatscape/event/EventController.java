package com.seatscape.event;

import com.seatscape.event.EventRepository.AdminSession;
import com.seatscape.event.EventRepository.EventDetail;
import com.seatscape.event.EventRepository.EventSummary;
import com.seatscape.event.EventRepository.SeatOffer;
import com.seatscape.event.EventRepository.SessionDetail;
import com.seatscape.venue.VenueLayoutResponse;
import com.seatscape.venue.VenueLayouts;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
class EventController {

  private final EventRepository events;
  private final VenueLayouts layouts;

  EventController(EventRepository events, VenueLayouts layouts) {
    this.events = events;
    this.layouts = layouts;
  }

  @GetMapping("/api/events")
  List<EventSummary> events() {
    return events.findOnSale();
  }

  @GetMapping("/api/events/{id}")
  ResponseEntity<EventDetail> event(@PathVariable long id) {
    return ResponseEntity.of(events.findById(id));
  }

  @GetMapping("/api/sessions/{id}")
  ResponseEntity<SessionDetail> session(@PathVariable long id) {
    return ResponseEntity.of(events.findSession(id));
  }

  /** Phần ít đổi: hình phòng, vị trí và điểm của ghế. Giá và trạng thái ở {@link #availability}. */
  @GetMapping("/api/sessions/{id}/layout")
  ResponseEntity<VenueLayoutResponse> layout(@PathVariable long id) {
    return ResponseEntity.of(events.findVenueCode(id).flatMap(layouts::findByVenueCode));
  }

  @GetMapping("/api/sessions/{id}/availability")
  ResponseEntity<List<SeatOffer>> availability(@PathVariable long id) {
    List<SeatOffer> offers = events.findOffers(id);
    return offers.isEmpty() ? ResponseEntity.notFound().build() : ResponseEntity.ok(offers);
  }

  @GetMapping("/api/admin/sessions")
  List<AdminSession> sessionsForAdmin() {
    return events.findForAdmin();
  }
}
