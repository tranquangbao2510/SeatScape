import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { BackLink } from '../BackLink'
import { formatWhen } from '../format'
import type { SessionDetail } from './events'
import { forgetHeldSession } from './heldSessions'
import { saveSelection } from './savedSelection'

/** Ban tổ chức đã huỷ suất. Có thể hiện ra giữa lúc đang chọn ghế, xếp hàng hay trả tiền. */
export function SessionCancelled({ session }: { session: SessionDetail }) {
  const { id, eventId, title, startsAt, venueName, cancelReason } = session
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    // Trang vừa đổi hẳn, nên đưa người dùng bàn phím và trình đọc màn hình tới đây.
    headingRef.current?.focus()
    forgetHeldSession(id)
    saveSelection(id, [])
  }, [id])

  return (
    <main className="notice">
      <h1 ref={headingRef} tabIndex={-1}>
        Suất diễn đã bị huỷ
      </h1>
      <p>
        <strong>{title}</strong>, {formatWhen(startsAt)}, {venueName}
      </p>
      <p>Lý do: {cancelReason}</p>
      <p>
        Đã mua vé thì được hoàn đủ tiền (mô phỏng), xem ở <Link to="/account">Vé của tôi</Link>.
        Chưa trả tiền thì bạn không mất gì.
      </p>
      <p>
        <BackLink to={`/events/${eventId}`} className="button">
          Chọn suất khác
        </BackLink>
      </p>
    </main>
  )
}
