package com.seatscape.venue;

import com.seatscape.venue.VenueRepository.Venue;
import java.util.Optional;
import org.springframework.stereotype.Service;

/** Sơ đồ khán phòng để trả qua API, dùng chung cho phòng và cho suất diễn. */
@Service
public class VenueLayouts {

  private final VenueRepository venues;

  VenueLayouts(VenueRepository venues) {
    this.venues = venues;
  }

  public Optional<VenueLayoutResponse> findByVenueCode(String code) {
    return venues.findByCode(code).map(VenueLayouts::toResponse);
  }

  private static VenueLayoutResponse toResponse(Venue venue) {
    LayoutConfig layout = venue.layout();
    return new VenueLayoutResponse(
        venue.code(),
        venue.name(),
        layout.type(),
        layout.eyeHeight(),
        layout.focus(),
        layout.stage(),
        layout.sections().stream()
            .map(section -> new VenueLayoutResponse.Section(section.code(), section.seatType()))
            .toList(),
        venue.formulaVersion(),
        LayoutGenerator.tiers(layout),
        venue.seats());
  }
}
