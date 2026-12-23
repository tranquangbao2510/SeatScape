package com.seatscape.venue;

import com.seatscape.venue.VenueRepository.Venue;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
class VenueController {

  private final VenueRepository venues;

  VenueController(VenueRepository venues) {
    this.venues = venues;
  }

  @GetMapping("/api/venues/{code}/layout")
  ResponseEntity<VenueLayoutResponse> layout(@PathVariable String code) {
    return ResponseEntity.of(venues.findByCode(code).map(this::toResponse));
  }

  private VenueLayoutResponse toResponse(Venue venue) {
    LayoutConfig layout = venue.layout();
    return new VenueLayoutResponse(
        venue.code(),
        venue.name(),
        layout.type(),
        layout.eyeHeight(),
        layout.focus(),
        layout.stage(),
        venue.formulaVersion(),
        LayoutGenerator.tiers(layout),
        venue.seats());
  }
}
