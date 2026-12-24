import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useAccount } from '../account/account'
import { Countdown } from './Countdown'
import { loadHeldSessions, type HeldSession } from './heldSessions'
import { fetchAvailability } from './holds'

type Reminder = HeldSession & { seatCount: number; endsAt: number }

/**
 * Chừa chỗ ở cuối trang đúng bằng chiều cao của dòng nhắc, không thì phần cuối trang bị che mà cuộn cũng
 * không tới. Chiều cao đổi theo số suất đang giữ và bề ngang màn hình.
 */
function reserveSpace(bar: HTMLElement) {
  const { style } = document.documentElement
  const observer = new ResizeObserver(() =>
    style.setProperty('--reminder-height', `${bar.offsetHeight}px`),
  )
  observer.observe(bar)
  return () => {
    observer.disconnect()
    style.removeProperty('--reminder-height')
  }
}

/** Đang giữ ghế mà đi sang trang khác thì nhắc còn mấy phút, và đưa đường quay lại. */
export function HoldReminder() {
  const { pathname } = useLocation()
  const { account } = useAccount()
  const [reminders, setReminders] = useState<Reminder[]>([])
  // Trang chọn ghế và trang trả tiền có đồng hồ riêng.
  const isHidden = !account || pathname.startsWith('/sessions/')

  useEffect(() => {
    if (isHidden) return
    const controller = new AbortController()
    let timer: number | undefined
    const ask = async () => {
      window.clearTimeout(timer)
      const answers = await Promise.all(
        loadHeldSessions().map(async ({ id, title }): Promise<Reminder[]> => {
          const next = await fetchAvailability(id, controller.signal).catch(() => null)
          // Mất mạng thì chưa biết còn giữ không, lần sau hỏi lại.
          if (!next?.myHold) return []
          const { seatIds, msLeft } = next.myHold
          return [{ id, title, seatCount: seatIds.length, endsAt: performance.now() + msLeft }]
        }),
      )
      if (controller.signal.aborted) return
      const found = answers.flat()
      setReminders(found)
      if (found.length === 0) return
      const soonest = Math.min(...found.map(({ endsAt }) => endsAt))
      // Hết giờ thì hỏi lại, để dòng nhắc tự mất.
      timer = window.setTimeout(ask, Math.max(1000, soonest - performance.now()))
    }
    void ask()
    // Máy ngủ dậy, hay vừa trả tiền ở tab khác.
    const askWhenVisible = () => {
      if (!document.hidden) void ask()
    }
    document.addEventListener('visibilitychange', askWhenVisible)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', askWhenVisible)
    }
  }, [isHidden, pathname])

  if (isHidden || reminders.length === 0) return null
  return (
    <aside ref={reserveSpace} className="hold-reminder" aria-label="Ghế đang giữ">
      {reminders.map(({ id, title, seatCount, endsAt }) => (
        <p key={id}>
          <span>
            Đang giữ {seatCount} ghế của {title}, còn <Countdown endsAt={endsAt} />
          </span>
          <Link to={`/sessions/${id}`}>Quay lại</Link>
        </p>
      ))}
    </aside>
  )
}
