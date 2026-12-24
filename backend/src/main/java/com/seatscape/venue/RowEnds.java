package com.seatscape.venue;

/**
 * Hai đầu hàng ghế có bước ra được không. Trái phải tính theo người ngồi nhìn lên sân khấu. Chỉ để
 * nhắc khi dãy ghế quá dài, không ảnh hưởng vị trí ghế.
 */
public enum RowEnds {
  OPEN,
  LEFT_BLOCKED,
  RIGHT_BLOCKED,
  BOTH_BLOCKED
}
