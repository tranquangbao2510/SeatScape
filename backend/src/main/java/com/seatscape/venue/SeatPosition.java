package com.seatscape.venue;

/**
 * Một ghế vừa được sinh ra, chưa có id. {@code y} là độ cao sàn tại hàng ghế.
 *
 * @param yaw độ, ghế quay sang trái bao nhiêu so với nhìn thẳng về phía Z âm
 * @param segment đoạn ghế giữa các lối đi, tính từ trái, bắt đầu từ 1
 */
record SeatPosition(
    String section,
    String row,
    int number,
    double x,
    double y,
    double z,
    double yaw,
    int segment) {}
