import { useEffect, useState } from 'react'
import { formatCountdown } from '../format'
import type { Sale } from './useSale'

const LAST_MINUTE_MS = 60_000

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

/** Tự đếm riêng, để mỗi giây chỉ mấy chữ số này được vẽ lại chứ không phải cả trang. */
function Countdown({ endsAt }: { endsAt: number }) {
  const [msLeft, setMsLeft] = useState(() => endsAt - performance.now())
  useEffect(() => {
    const tick = () => setMsLeft(endsAt - performance.now())
    tick()
    const timer = window.setInterval(tick, 250)
    return () => window.clearInterval(timer)
  }, [endsAt])

  const isLastMinute = msLeft <= LAST_MINUTE_MS
  return (
    <>
      {/* role="timer" thì trình đọc màn hình không đọc lại từng giây. */}
      <strong role="timer" className={isLastMinute ? 'is-urgent' : undefined}>
        {formatCountdown(msLeft)}
      </strong>
      <span role="status" className="visually-hidden">
        {isLastMinute && 'Chỉ còn một phút giữ ghế.'}
      </span>
    </>
  )
}
