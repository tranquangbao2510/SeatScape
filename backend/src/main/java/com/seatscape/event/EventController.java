package com.seatscape.event;

import com.seatscape.event.EventRepository.AdminSession;
import com.seatscape.event.EventRepository.EventDetail;
import com.seatscape.event.EventRepository.EventSummary;
import com.seatscape.event.EventRepository.SeatPrice;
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

  /**
   * Hình phòng, vị trí và điểm của ghế. Cùng với {@link #prices} là phần ít đổi, trang web chỉ tải
   * một lần. Ghế nào còn trống thì hỏi lại liên tục, ở {@link HoldController}.
   */
  @GetMapping("/api/sessions/{id}/layout")
  ResponseEntity<VenueLayoutResponse> layout(@PathVariable long id) {
    return ResponseEntity.of(events.findVenueCode(id).flatMap(layouts::findByVenueCode));
  }

  @GetMapping("/api/sessions/{id}/prices")
  ResponseEntity<List<SeatPrice>> prices(@PathVariable long id) {
    List<SeatPrice> prices = events.findPrices(id);
    return prices.isEmpty() ? ResponseEntity.notFound().build() : ResponseEntity.ok(prices);
  }

  @GetMapping("/api/admin/sessions")
  List<AdminSession> sessionsForAdmin() {
    return events.findForAdmin();
  }
}
