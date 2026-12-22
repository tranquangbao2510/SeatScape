package com.seatscape.health;

import java.time.Instant;

/**
 * Kết quả kiểm tra hệ thống. {@code schemaVersion} và {@code databaseTime} là null khi không hỏi
 * được database.
 */
public record HealthResponse(
    Status status, Status database, String schemaVersion, Instant databaseTime) {

  public enum Status {
    UP,
    DOWN
  }

  static HealthResponse up(String schemaVersion, Instant databaseTime) {
    return new HealthResponse(Status.UP, Status.UP, schemaVersion, databaseTime);
  }

  static HealthResponse databaseDown() {
    return new HealthResponse(Status.DOWN, Status.DOWN, null, null);
  }
}
