package com.seatscape.venue;

import com.seatscape.venue.PlanRejectedException.Reason;
import com.seatscape.venue.VenueRepository.Seat;
import com.seatscape.venue.VenueRepository.SeatKey;
import com.seatscape.venue.VenueRepository.Venue;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** Sơ đồ khán phòng để trả qua API, dùng chung cho phòng và cho suất diễn, và việc sửa sơ đồ. */
@Service
public class VenueLayouts {

  private final VenueRepository venues;

  VenueLayouts(VenueRepository venues) {
    this.venues = venues;
  }

  public record EditableVenue(String code, String name, int seatCount) {}

  public record CurrentPlan(String code, String name, int revision, SeatingPlan plan) {}

  /**
   * @param layout ghế chưa có trong database thì mang id âm
   * @param held ghế đang có người giữ, kể cả ghế không còn trong sơ đồ mới
   */
  public record Preview(
      VenueLayoutResponse layout, List<Long> held, List<Long> sold, PlanImpact impact) {}

  public Optional<VenueLayoutResponse> findByVenueCode(String code) {
    return venues.findByCode(code).map(VenueLayouts::toResponse);
  }

  public List<EditableVenue> findEditable() {
    return venues.findEditable();
  }

  /** Rỗng nếu không có phòng này, hoặc phòng không cho tự chỉnh. */
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Optional<CurrentPlan> findPlan(String code) {
    return venues.findEditable(code).map(VenueLayouts::toPlan);
  }

  /** Dựng thử và chấm điểm sơ đồ mới, không lưu gì. Rỗng khi nào thì xem {@link #findPlan}. */
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Optional<Preview> preview(String code, SeatingPlan plan) {
    return venues
        .findEditable(code)
        .map(venue -> {
          LayoutConfig layout = plan.applyTo(venue.layout());
          Map<SeatKey, Long> ids =
              venue.seats().stream().collect(Collectors.toMap(SeatKey::of, Seat::id));
          List<SeatPosition> positions = LayoutGenerator.seats(layout);
          List<SeatView> views = venues.score(layout);
          List<Seat> seats = new ArrayList<>(positions.size());
          for (int i = 0; i < positions.size(); i++) {
            SeatPosition at = positions.get(i);
            long id = ids.getOrDefault(SeatKey.of(at), -1L - i);
            seats.add(new Seat(id, at, views.get(i)));
          }
          var taken = venues.findTaken(venue.id());
          return new Preview(
              toResponse(venue.withLayout(layout, seats)),
              taken.stream().filter(seat -> !seat.isSold()).map(VenueRepository.Taken::id).toList(),
              taken.stream().filter(VenueRepository.Taken::isSold).map(it -> it.id()).toList(),
              VenueRepository.impactOf(positions, taken));
        });
  }

  /**
   * Lưu sơ đồ mới. Nơi gọi phải thêm ghế mới vào các suất sắp diễn trong cùng giao dịch.
   *
   * @param revision bản sơ đồ mà người dùng đã mở ra để sửa
   * @param allowsMoving đồng ý dời chỗ ghế đã có người giữ hoặc mua
   * @return rỗng khi nào thì xem {@link #findPlan}
   */
  @Transactional
  public Optional<CurrentPlan> change(
      String code, int revision, SeatingPlan plan, boolean allowsMoving) {
    // Khoá trước rồi mới đọc, để không ai giữ hay mua ghế trong lúc kiểm tra.
    venues.lockSeats();
    Optional<Venue> found = venues.findEditable(code);
    if (found.isEmpty()) return Optional.empty();
    Venue venue = found.get();
    if (venue.revision() != revision) {
      throw new PlanRejectedException(Reason.STALE, "Sơ đồ vừa được sửa ở nơi khác");
    }
    LayoutConfig layout = plan.applyTo(venue.layout());
    PlanImpact impact =
        VenueRepository.impactOf(LayoutGenerator.seats(layout), venues.findTaken(venue.id()));
    if (!impact.lost().isEmpty()) {
      throw new PlanRejectedException(
          Reason.SEATS_LOST,
          "Sơ đồ mới bỏ mất %d ghế đã có người giữ hoặc mua".formatted(impact.lost().size()));
    }
    if (!impact.moved().isEmpty() && !allowsMoving) {
      throw new PlanRejectedException(
          Reason.SEATS_MOVED,
          "Sơ đồ mới dời %d ghế đã có người giữ hoặc mua".formatted(impact.moved().size()));
    }
    venues.save(new VenueRepository.NamedVenue(code, venue.name(), layout, plan.prices()));
    return findPlan(code);
  }

  private static CurrentPlan toPlan(Venue venue) {
    return new CurrentPlan(
        venue.code(),
        venue.name(),
        venue.revision(),
        new SeatingPlan(venue.layout().sections(), venue.sectionPrices()));
  }

  private static VenueLayoutResponse toResponse(Venue venue) {
    LayoutConfig layout = venue.layout();
    return new VenueLayoutResponse(
        venue.code(),
        venue.name(),
        venue.revision(),
        layout.type(),
        layout.outdoor(),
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
