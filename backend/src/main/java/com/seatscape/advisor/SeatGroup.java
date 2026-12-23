package com.seatscape.advisor;

import java.util.List;
import java.util.stream.IntStream;

/**
 * Một nhóm ghế có thể đem ra gợi ý.
 *
 * @param seats theo thứ tự ghế trong phòng
 * @param fit nhóm hợp ý tới đâu, từ 0 đến 100, một số lẻ
 */
record SeatGroup(List<OfferedSeat> seats, double fit) {

  long total() {
    return seats.stream().mapToLong(OfferedSeat::price).sum();
  }

  long highestPrice() {
    return seats.stream().mapToLong(OfferedSeat::price).max().orElseThrow();
  }

  /** Cả nhóm ngồi liền một mạch, không bị lối đi hay ai chen giữa. */
  boolean isTogether() {
    return IntStream.range(1, seats.size())
        .allMatch(i -> seats.get(i).isRightAfter(seats.get(i - 1)));
  }

  boolean overlaps(SeatGroup other) {
    return seats.stream().anyMatch(other.seats::contains);
  }

  boolean sharesRow(SeatGroup other) {
    return seats.stream().anyMatch(seat -> other.seats.stream().anyMatch(seat::isInRowOf));
  }

  List<Long> seatIds() {
    return seats.stream().map(OfferedSeat::id).toList();
  }
}
