package com.seatscape.venue;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
class VenueController {

  private final VenueLayouts layouts;

  VenueController(VenueLayouts layouts) {
    this.layouts = layouts;
  }

  @GetMapping("/api/venues/{code}/layout")
  ResponseEntity<VenueLayoutResponse> layout(@PathVariable String code) {
    return ResponseEntity.of(layouts.findByVenueCode(code));
  }
}
