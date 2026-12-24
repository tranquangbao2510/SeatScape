import { Countdown } from './Countdown'
import type { Sale } from './useSale'

/**
 * Đang giữ ghế nào, còn bao lâu, và nút bỏ giữ. Chưa giữ ghế mà suất có hàng chờ thì nói lượt chọn ghế
 * còn bao lâu, còn chưa mở bán thì đếm ngược tới giờ mở bán.
 */
export function HoldStatus({ sale }: { sale: Sale }) {
  const { hold, holdEndsAt, visitEndsAt, opensAt, isHoldingSelection, isSending, nameOf, release } =
    sale
  if (!hold || holdEndsAt === null) {
    if (opensAt !== null) {
      return (
        <div className="hold-status">
          <p>
            Mở bán sau <Countdown endsAt={opensAt} lastMinute="Còn một phút nữa là mở bán." />
          </p>
        </div>
      )
    }
    if (visitEndsAt === null) return null
    return (
      <div className="hold-status">
        <p>
          Còn <Countdown endsAt={visitEndsAt} lastMinute="Chỉ còn một phút để chọn ghế." /> để chọn
          ghế
        </p>
      </div>
    )
  }
  return (
    <div className="hold-status">
      <p>
        {/* Tên ghế nằm cuối, để màn hình hẹp có cắt bớt thì vẫn thấy đồng hồ. */}
        Giữ thêm <Countdown endsAt={holdEndsAt} />
        {!isHoldingSelection && `: ${hold.seatIds.map(nameOf).join(', ')}`}
      </p>
      <button type="button" aria-disabled={isSending} onClick={release}>
        Bỏ giữ
      </button>
    </div>
  )
}
