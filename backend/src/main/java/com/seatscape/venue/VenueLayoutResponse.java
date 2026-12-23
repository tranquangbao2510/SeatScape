package com.seatscape.venue;

import java.util.List;

/**
 * Mọi thứ cần để vẽ một khán phòng. Toạ độ tính bằng mét, xem {@link LayoutConfig}.
 *
 * @param stage {@code null} nếu là rạp phim
 * @param sections mẫu ghế của từng khu
 * @param formulaVersion điểm ghế được tính bằng bản công thức nào
 */
public record VenueLayoutResponse(
    String code,
    String name,
    VenueType type,
    double eyeHeight,
    LayoutConfig.Focus focus,
    LayoutConfig.Stage stage,
    List<Section> sections,
    String formulaVersion,
    List<Tier> tiers,
    List<VenueRepository.Seat> seats) {

  public record Section(String code, SeatType seatType) {}
}
