package com.seatscape.advisor;

/** Điều người dùng coi trọng hơn bình thường. Mỗi điều ứng với một tiêu chí chấm điểm ghế. */
public enum Priority {
  /** Ngồi gần trục giữa. */
  CENTER,
  /** Ít bị người phía trước che. */
  CLEAR_VIEW,
  /** Không phải ngước hay cúi nhiều. */
  EASY_ON_NECK
}
