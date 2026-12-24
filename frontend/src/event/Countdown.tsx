import { useEffect, useState } from 'react'
import { formatCountdown } from '../format'

const LAST_MINUTE_MS = 60_000

type Props = {
  endsAt: number
  /** Đọc cho người dùng trình đọc màn hình khi còn một phút. */
  lastMinute?: string
}

/** Còn bao lâu nữa tới `endsAt`, tính theo `performance.now()`. Tự đếm riêng, để mỗi giây chỉ mấy chữ số này được vẽ lại chứ không phải cả trang. */
export function Countdown({ endsAt, lastMinute = 'Chỉ còn một phút giữ ghế.' }: Props) {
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
      <strong role="timer" className={isLastMinute ? 'countdown is-urgent' : 'countdown'}>
        {formatCountdown(msLeft)}
      </strong>
      <span role="status" className="visually-hidden">
        {isLastMinute && lastMinute}
      </span>
    </>
  )
}
