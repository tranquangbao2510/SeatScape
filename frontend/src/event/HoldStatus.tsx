import { Countdown } from './Countdown'
import type { Sale } from './useSale'

/** Đang giữ ghế nào, còn bao lâu, và nút bỏ giữ. Không hiện gì khi không giữ ghế. */
export function HoldStatus({ sale }: { sale: Sale }) {
  const { hold, holdEndsAt, isHoldingSelection, isSending, nameOf, release } = sale
  if (!hold || holdEndsAt === null) return null
  return (
    <div className="hold-status">
      <p>
        {/* Tên ghế nằm cuối, để màn hình hẹp có cắt bớt thì vẫn thấy đồng hồ. */}
        Còn <Countdown endsAt={holdEndsAt} /> giữ{' '}
        {isHoldingSelection ? 'các ghế này' : hold.seatIds.map(nameOf).join(', ')}
      </p>
      <button type="button" aria-disabled={isSending} onClick={release}>
        Bỏ giữ
      </button>
    </div>
  )
}
