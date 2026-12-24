package com.seatscape.advisor;

import java.util.List;

/**
 * Lời tư vấn: tối đa ba lựa chọn, hoặc lý do không có lựa chọn nào.
 *
 * @param problem {@code null} khi có ít nhất một lựa chọn
 */
public record SeatAdvice(List<Option> options, Problem problem) {

  /** Vì sao nhóm ghế này được đưa ra. */
  public enum Reason {
    /** Hợp ý nhất, không xét giá. Cho ngồi tách mà còn nhóm liền thì lấy nhóm liền. */
    BEST_VIEW,
    /** Đáng tiền nhất: rẻ hơn nhiều mà chỉ kém một chút. */
    BEST_VALUE,
    CHEAPEST,
    /** Không đứng đầu mặt nào, đưa ra để có thêm chỗ khác mà chọn. */
    ALTERNATIVE
  }

  /**
   * @param reasons một nhóm ghế có thể vừa đẹp nhất vừa rẻ nhất
   * @param seatIds theo thứ tự ghế trong phòng
   * @param total đồng Việt Nam
   * @param averageScore trung bình điểm tầm nhìn của các ghế, chưa tính ý thích của người dùng
   */
  public record Option(
      List<Reason> reasons,
      List<Long> seatIds,
      long total,
      boolean together,
      int averageScore,
      int lowestScore) {}

  public enum Blocker {
    NOT_ENOUGH_SEATS,
    NOT_TOGETHER,
    BUDGET
  }

  /**
   * Điều kiện nào đang chặn, và nới ra tới đâu thì có ghế.
   *
   * @param freeSeats cả phòng còn mấy ghế trống
   * @param longestRun còn nhiều nhất mấy ghế liền nhau
   * @param budgetNeeded ngân sách thấp nhất để có ghế, cùng kiểu với ngân sách người dùng nhập.
   *     {@code null} nếu không phải do ngân sách
   * @param splitHelps cho nhóm ngồi tách là có ghế ngay, không phải đổi gì khác
   */
  public record Problem(
      Blocker blocker, int freeSeats, int longestRun, Long budgetNeeded, boolean splitHelps) {}
}
