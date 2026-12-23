package com.seatscape.event;

import com.seatscape.venue.SeatingPlan;
import com.seatscape.venue.VenueLayouts;
import com.seatscape.venue.VenueLayouts.CurrentPlan;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Đổi sơ đồ sân và các suất sắp diễn ở sân đó, trong cùng một giao dịch. */
@Service
class SeatingPlanService {

  private final VenueLayouts layouts;
  private final EventRepository events;

  SeatingPlanService(VenueLayouts layouts, EventRepository events) {
    this.layouts = layouts;
    this.events = events;
  }

  /**
   * @see VenueLayouts#change
   */
  @Transactional
  Optional<CurrentPlan> change(String code, int revision, SeatingPlan plan, boolean allowsMoving) {
    Optional<CurrentPlan> changed = layouts.change(code, revision, plan, allowsMoving);
    if (changed.isPresent()) events.followPlan(code);
    return changed;
  }
}
