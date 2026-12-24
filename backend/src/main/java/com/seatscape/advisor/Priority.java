package com.seatscape.advisor;

/** Điều người dùng coi trọng hơn bình thường. Cách tính nằm ở {@link SeatFit}. */
public enum Priority {
  /** Ngồi gần trục giữa. */
  CENTER,
  /** Ít bị người phía trước che. */
  CLEAR_VIEW,
  /** Không phải ngước cổ. Nhìn xuống thoai thoải thì không sao. */
  EASY_ON_NECK
}
