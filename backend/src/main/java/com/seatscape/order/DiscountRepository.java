package com.seatscape.order;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Các mã giảm giá. Mã luôn viết hoa. */
@Repository
class DiscountRepository {

  private static final String TODAY =
      "(statement_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date";

  private static final String SELECT =
      """
      SELECT id, code, kind, value, last_day, max_uses, used, is_stopped,
             last_day < %s AS is_expired
      FROM discount_codes
      """
          .formatted(TODAY);

  private final JdbcClient jdbc;

  DiscountRepository(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  enum Kind {
    PERCENT,
    AMOUNT
  }

  /**
   * @param value số phần trăm hoặc số đồng, tuỳ {@code kind}
   * @param lastDay dùng được tới hết ngày này, theo giờ Việt Nam
   * @param used số đơn đã trả tiền có dùng mã này, không kể đơn đã huỷ hết vé
   */
  record DiscountCode(
      long id,
      String code,
      Kind kind,
      long value,
      LocalDate lastDay,
      int maxUses,
      int used,
      boolean isStopped,
      boolean isExpired) {

    /** Đơn này được giảm bao nhiêu. Lẻ thì làm tròn xuống, và không bao giờ giảm quá số tiền. */
    long discountOf(long total) {
      return switch (kind) {
        case PERCENT -> total * value / 100;
        case AMOUNT -> Math.min(value, total);
      };
    }
  }

  /** Mới tạo lên trước. */
  List<DiscountCode> findAll() {
    return jdbc.sql(SELECT + "ORDER BY id DESC").query(DiscountCode.class).list();
  }

  Optional<DiscountCode> find(String code) {
    return jdbc.sql(SELECT + "WHERE code = :code")
        .param("code", code)
        .query(DiscountCode.class)
        .optional();
  }

  /**
   * Như {@link #find}, và giữ mã này tới hết giao dịch: ai dùng cùng mã thì phải chờ, nên số lượt
   * đọc được không đổi cho tới lúc {@link #countUse}. Phải khoá người dùng và ghế trước.
   */
  @Transactional(propagation = Propagation.MANDATORY)
  public Optional<DiscountCode> lock(String code) {
    return jdbc.sql(SELECT + "WHERE code = :code FOR NO KEY UPDATE")
        .param("code", code)
        .query(DiscountCode.class)
        .optional();
  }

  void countUse(long id) {
    jdbc.sql("UPDATE discount_codes SET used = used + 1 WHERE id = :id").param("id", id).update();
  }

  /**
   * Trả lại lượt cho các đơn đã huỷ hết vé.
   *
   * @param ids mã của từng đơn, một mã có thể lặp lại
   */
  void giveBackUses(List<Long> ids) {
    jdbc.sql(
            """
            UPDATE discount_codes code SET used = used - back.uses
            FROM (SELECT id, count(*)::integer AS uses
                  FROM unnest(:ids::bigint[]) AS id GROUP BY id) AS back
            WHERE code.id = back.id
            """)
        .param("ids", ids.toArray(Long[]::new))
        .update();
  }

  boolean isUsedBy(long userId, long codeId) {
    return jdbc.sql(
            """
            SELECT EXISTS (SELECT 1 FROM orders
                           WHERE discount_code_id = :codeId AND user_id = :userId
                             AND status = 'PAID')
            """)
        .param("codeId", codeId)
        .param("userId", userId)
        .query(Boolean.class)
        .single();
  }

  /**
   * @return {@code false} nếu đã có mã này
   */
  boolean create(String code, Kind kind, long value, LocalDate lastDay, int maxUses) {
    return jdbc.sql(
                """
                INSERT INTO discount_codes (code, kind, value, last_day, max_uses)
                VALUES (:code, :kind, :value, :lastDay, :maxUses)
                ON CONFLICT (code) DO NOTHING
                """)
            .param("code", code)
            .param("kind", kind.name())
            .param("value", value)
            .param("lastDay", lastDay)
            .param("maxUses", maxUses)
            .update()
        == 1;
  }

  /**
   * @return {@code false} nếu không có mã này
   */
  boolean setStopped(long id, boolean isStopped) {
    return jdbc.sql("UPDATE discount_codes SET is_stopped = :isStopped WHERE id = :id")
            .param("isStopped", isStopped)
            .param("id", id)
            .update()
        == 1;
  }
}
