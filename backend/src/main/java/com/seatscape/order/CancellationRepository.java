package com.seatscape.order;

import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Đổi vé và đơn sang đã huỷ. Tiền hoàn của một vé là đúng số đã trả cho vé đó. */
@Repository
@Transactional(propagation = Propagation.MANDATORY)
class CancellationRepository {

  private final JdbcClient jdbc;

  CancellationRepository(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  record LockedTicket(long id, long seatId, boolean isValid, boolean isUsed) {}

  /**
   * @param refund đồng Việt Nam
   */
  record Refund(long orderId, long refund) {}

  /** Khoá các vé của đơn, để cửa soát vé không cho vào bằng vé đang bị huỷ. */
  public List<LockedTicket> lockTickets(long orderId) {
    return jdbc.sql(
            """
            SELECT id, seat_id, status = 'VALID' AS is_valid, used_at IS NOT NULL AS is_used
            FROM tickets WHERE order_id = :orderId ORDER BY id FOR UPDATE
            """)
        .param("orderId", orderId)
        .query((rs, rowNum) ->
            new LockedTicket(
                rs.getLong("id"),
                rs.getLong("seat_id"),
                rs.getBoolean("is_valid"),
                rs.getBoolean("is_used")))
        .list();
  }

  public void cancelTickets(List<Long> ids, long userId) {
    jdbc.sql(
            """
            UPDATE tickets
            SET status = 'CANCELLED', cancelled_at = statement_timestamp(), cancelled_by = :userId
            WHERE id = ANY(:ids) AND status = 'VALID'
            """)
        .param("userId", userId)
        .param("ids", ids.toArray(Long[]::new))
        .update();
  }

  /**
   * Huỷ mọi vé còn hiệu lực của suất, kể cả vé đã vào cửa: suất không diễn thì ai cũng được hoàn.
   *
   * @return mỗi vé vừa huỷ một dòng
   */
  public List<Refund> cancelAllTickets(long sessionId, long adminId) {
    return jdbc.sql(
            """
            UPDATE tickets
            SET status = 'CANCELLED', cancelled_at = statement_timestamp(), cancelled_by = :adminId
            WHERE session_id = :sessionId AND status = 'VALID'
            RETURNING order_id, price - discount AS refund
            """)
        .param("adminId", adminId)
        .param("sessionId", sessionId)
        .query(Refund.class)
        .list();
  }

  /**
   * Đơn nào không còn vé hiệu lực thì thành đã huỷ.
   *
   * @return mã giảm giá của từng đơn vừa huỷ, đơn không dùng mã thì không có
   */
  public List<Long> closeEmptyOrders(List<Long> orderIds) {
    return jdbc.sql(
            """
            WITH closed AS (
              UPDATE orders o SET status = 'CANCELLED'
              WHERE id = ANY(:ids) AND status = 'PAID'
                AND NOT EXISTS (SELECT FROM tickets WHERE order_id = o.id AND status = 'VALID')
              RETURNING discount_code_id)
            SELECT discount_code_id FROM closed WHERE discount_code_id IS NOT NULL
            """)
        .param("ids", orderIds.toArray(Long[]::new))
        .query(Long.class)
        .list();
  }
}
