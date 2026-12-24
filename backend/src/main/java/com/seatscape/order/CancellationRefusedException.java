package com.seatscape.order;

/** Người mua không tự huỷ được các vé này. Không vé nào bị huỷ. */
class CancellationRefusedException extends RuntimeException {

  private static final long serialVersionUID = 1L;

  enum Reason {
    /** Có vé đã được quét cho vào. */
    USED,
    /** Quá sát giờ diễn, hoặc đã diễn. */
    TOO_LATE
  }

  private final Reason reason;

  CancellationRefusedException(Reason reason) {
    super("Không huỷ được vé: " + reason);
    this.reason = reason;
  }

  Reason reason() {
    return reason;
  }
}
