package com.seatscape.venue;

import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

@RestController
class VenueController {

  private final VenueLayoutCache layouts;

  VenueController(VenueLayoutCache layouts) {
    this.layouts = layouts;
  }

  @GetMapping("/api/venues/{code}/layout")
  ResponseEntity<byte[]> layout(
      @PathVariable String code,
      @RequestHeader(name = HttpHeaders.ACCEPT_ENCODING, required = false) String acceptEncoding) {
    return layouts.respond(code, acceptEncoding);
  }
}
