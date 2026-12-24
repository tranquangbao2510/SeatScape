package com.seatscape;

import org.springframework.jdbc.core.simple.JdbcClient;

/** Đánh dấu thẳng trong database là suất đã huỷ, cho các test không cần đi qua việc hoàn tiền. */
public final class CancelledSession {

  private CancelledSession() {}

  public static void mark(JdbcClient jdbc, long sessionId) {
    jdbc.sql(
            """
            WITH admin AS (
              INSERT INTO users (email, password_hash, role)
              VALUES ('nguoi-huy-suat@example.com', '', 'ADMIN')
              ON CONFLICT (email) DO UPDATE SET role = excluded.role
              RETURNING id)
            UPDATE event_sessions
            SET status = 'CANCELLED', cancel_reason = 'Mất điện', cancelled_at = now(),
                cancelled_by = admin.id
            FROM admin WHERE event_sessions.id = :id
            """)
        .param("id", sessionId)
        .update();
  }
}
