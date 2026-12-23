package com.seatscape.venue;

/** Sơ đồ hợp lệ nhưng chưa lưu được. Không có gì thay đổi trong database. */
public class PlanRejectedException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  public enum Reason {
    /** Có người lưu bản khác sau khi trang này được mở ra. */
    STALE,
    /** Sơ đồ mới bỏ mất ghế đã có người giữ hoặc mua. */
    SEATS_LOST,
    /** Sơ đồ mới dời ghế đã có người giữ hoặc mua, mà người sửa chưa đồng ý việc đó. */
    SEATS_MOVED
  }

  private final Reason reason;

  PlanRejectedException(Reason reason, String message) {
    super(message);
    this.reason = reason;
  }

  public Reason reason() {
    return reason;
  }
}
