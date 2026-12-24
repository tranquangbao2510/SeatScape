import { useEffect, useEffectEvent, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useAccount } from '../account/account'
import { ApiError } from '../api'
import { BackLink } from '../BackLink'
import type { CameFrom } from '../cameFrom'
import { formatOpening, formatWhen } from '../format'
import { usePageTitle } from '../usePageTitle'
import { RoomLoading } from '../venue/RoomLoading'
import { Countdown } from './Countdown'
import type { SessionDetail } from './events'
import { joinQueue, type Turn } from './queue'

const ASK_EVERY_MS = 4000
/** Trước giờ mở bán thì chỉ cần cho biết là còn mở trang. Phải ngắn hơn `seatscape.queue.away` nhiều. */
const ASK_BEFORE_OPENING_MS = 30_000
/** Hỏi hỏng chừng này lần liền thì báo là mất kết nối. */
const MAX_MISSED_ANSWERS = 2

type Props = {
  session: SessionDetail
  /** Vừa ở trong mà lượt đã hết. Không tự xếp lại, kẻo trang bỏ quên cứ chiếm chỗ mãi. */
  isOver: boolean
  onRejoin: () => void
  /** Đã tới lượt. */
  onEnter: () => void
}

/** Suất đang có hàng chờ. Tới lượt thì tự vào chọn ghế. */
export function QueuePage({ session, isOver, onRejoin, onEnter }: Props) {
  const { account } = useAccount()
  const { pathname } = useLocation()
  if (account === undefined) return <RoomLoading />

  const cameFrom: CameFrom = { from: pathname, isPrevious: true }
  if (account === null) {
    return (
      <Notice session={session}>
        {session.opensAt ? (
          <p>
            Mở bán lúc {formatOpening(session.opensAt)}, và có hàng chờ. Đăng nhập trước giờ đó để
            được bốc thăm số thứ tự.
          </p>
        ) : (
          <p>Suất này đang có hàng chờ. Đăng nhập để lấy chỗ, hoặc để vào tiếp nếu đã tới lượt.</p>
        )}
        <p>
          <Link to="/login" state={cameFrom} className="button">
            Đăng nhập để xếp hàng
          </Link>
        </p>
      </Notice>
    )
  }
  if (isOver) {
    return (
      <Notice session={session}>
        <p role="alert">
          <strong>Lượt chọn ghế của bạn đã hết.</strong>
        </p>
        <p>
          <button type="button" className="primary" onClick={onRejoin}>
            Xếp hàng lại
          </button>
        </p>
        <p>
          Nếu vừa thanh toán xong thì vé nằm ở <Link to="/account">Vé của tôi</Link>.
        </p>
      </Notice>
    )
  }
  return <Waiting session={session} onEnter={onEnter} />
}

/** Tên thẻ, để đang ở tab khác vẫn biết còn bao nhiêu người. */
const placeText = ({ ahead, opensInMs }: Turn) =>
  opensInMs !== null ? 'Sắp mở bán' : ahead === 0 ? 'Kế tiếp' : `Còn ${ahead} người`

function Waiting({ session, onEnter }: { session: SessionDetail; onEnter: () => void }) {
  const { setAccount } = useAccount()
  const [turn, setTurn] = useState<Turn | null>(null)
  /** Mở bán lúc nào, theo `performance.now()`. */
  const [opensAt, setOpensAt] = useState<number | null>(null)
  const [isStale, setIsStale] = useState(false)
  usePageTitle(turn ? `${placeText(turn)}, ${session.title}` : session.title)
  const enter = useEffectEvent(onEnter)

  useEffect(() => {
    const controller = new AbortController()
    let timer: number | undefined
    let isAsking = false
    let missed = 0
    let wait = ASK_EVERY_MS
    // Tab ẩn vẫn hỏi, khác với trang chọn ghế: người ta thường mở tab khác trong lúc chờ.
    const ask = async () => {
      window.clearTimeout(timer)
      if (isAsking) return
      isAsking = true
      try {
        const next = await joinQueue(session.id, controller.signal)
        if (controller.signal.aborted) return
        missed = 0
        setIsStale(false)
        if (next.inside) {
          enter()
          return
        }
        setTurn(next)
        const { opensInMs } = next
        setOpensAt(opensInMs === null ? null : performance.now() + opensInMs)
        // Thứ tự đã bốc thăm, nên tới giờ hỏi trễ một chút không thiệt gì, mà mọi người không cùng
        // hỏi trong một tích tắc.
        wait =
          opensInMs === null
            ? ASK_EVERY_MS
            : Math.min(ASK_BEFORE_OPENING_MS, opensInMs) + Math.random() * 1000
      } catch (error) {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 401) {
          setAccount(null)
          return
        }
        missed += 1
        wait = ASK_EVERY_MS
        if (missed >= MAX_MISSED_ANSWERS) setIsStale(true)
      }
      isAsking = false
      timer = window.setTimeout(ask, wait)
    }
    // Điện thoại vừa mở khoá thì hỏi ngay, không chờ tới lượt.
    const askWhenVisible = () => {
      if (!document.hidden) void ask()
    }
    void ask()
    document.addEventListener('visibilitychange', askWhenVisible)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', askWhenVisible)
    }
  }, [session.id, setAccount])

  // Còn chỗ thì vào luôn, không để màn hàng chờ chớp lên.
  if (!turn && !isStale) return <RoomLoading />
  return (
    <Notice session={session}>
      {opensAt !== null && (
        <>
          <p className="queue-place">
            Mở bán sau <Countdown endsAt={opensAt} lastMinute="Còn một phút nữa là mở bán." />
          </p>
          <p>
            Cứ để trang này mở. Tới giờ, ai đang chờ thì được bốc thăm số thứ tự, vào sớm hay muộn
            đều như nhau.
          </p>
        </>
      )}
      {turn && opensAt === null && (
        <p className="queue-place" role="status">
          {turn.ahead === 0 ? (
            <strong>Bạn là người kế tiếp</strong>
          ) : (
            <>
              Còn <strong>{turn.ahead.toLocaleString('vi-VN')}</strong> người trước bạn
            </>
          )}
        </p>
      )}
      {opensAt === null && <p>Cứ để trang này mở, tới lượt là tự vào chọn ghế.</p>}
      <p role="alert">{isStale && 'Mất kết nối, đang thử lại. Chỗ của bạn vẫn còn.'}</p>
    </Notice>
  )
}

function Notice({ session, children }: { session: SessionDetail; children: React.ReactNode }) {
  return (
    <main className="notice queue">
      <h1>{session.title}</h1>
      <p>
        {formatWhen(session.startsAt)}, {session.venueName}
      </p>
      {children}
      <p>
        <BackLink to={`/events/${session.eventId}`}>Chọn suất khác</BackLink>
      </p>
    </main>
  )
}
