package com.seatscape.advisor;

/** Ngân sách là cho cả nhóm, hay cho mỗi vé. */
public enum BudgetScope {
  TOTAL,
  PER_TICKET,
  /** Chưa nói rõ. Phải hỏi lại người dùng, không được đoán. */
  UNKNOWN
}
