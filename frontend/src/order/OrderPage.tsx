import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useRef } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { Poster } from '../event/Poster'
import { artOf } from '../event/posters/art'
import { formatDay, formatExactWhen, formatMoney, formatTime, formatWhen } from '../format'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { seatCode } from '../venue/seatSelection'
import { fetchOrder, seatCodes, type Order } from './orders'

const NO_TICKET: Record<Exclude<Order['status'], 'PAID'>, string> = {
  PENDING: 'Đơn này đang chờ thanh toán.',
  FAILED: 'Thanh toán bị từ chối nên đơn này không có vé.',
  EXPIRED: 'Quá thời gian thanh toán nên các ghế đã được trả lại. Đơn này không có vé.',
}

/** Một đơn của mình, và các vé nếu đã trả tiền. */
export function OrderPage() {
  const { id } = useParams<'id'>()
  const [data, retry] = useLoaded(fetchOrder, id!)
  const isLoaded = data.kind === 'loaded'
  const isNew = (useLocation().state as { isNew?: boolean } | null)?.isNew
  const headingRef = useRef<HTMLHeadingElement>(null)
  usePageTitle(data.kind === 'loaded' ? `Vé ${data.value.order.title}` : undefined)

  // Vừa trả tiền xong thì nút đã bấm không còn nữa, nên đưa người dùng bàn phím và trình đọc màn hình
  // tới đây.
  useEffect(() => {
    if (isLoaded && isNew) headingRef.current?.focus()
  }, [isLoaded, isNew])

  if (data.kind === 'loading') return <Loading />
  if (data.kind === 'failed') return <LoadFailed what="đơn" error={data.error} onRetry={retry} />
  const { order, tickets } = data.value
  return (
    <main className="page">
      {/* Có vé thì tên, giờ và chỗ đã nằm trên từng vé, không nhắc lại ở đây. */}
      <h1 ref={headingRef} tabIndex={-1}>
        {order.status !== 'PAID' ? order.title : isNew ? 'Đã có vé' : 'Vé của bạn'}
      </h1>
      {order.status === 'PAID' ? (
        <p>
          {tickets.length > 1 ? 'Mỗi người đưa một mã QR ở cửa vào.' : 'Đưa mã QR này ở cửa vào.'}
        </p>
      ) : (
        <>
          <p>
            {formatWhen(order.startsAt)}, {order.venueName}
          </p>
          <p>
            Ghế {seatCodes(order.seats)}, {formatMoney(order.total)}
          </p>
          <p>{NO_TICKET[order.status]}</p>
        </>
      )}
      <p className="simulation-note">
        <strong>Đơn mô phỏng.</strong> Sự kiện không có thật và không có tiền nào bị trừ.
      </p>
      {tickets.length > 0 && (
        <ul className="ticket-list">
          {tickets.map(({ id, seat, price, discount, qrToken, usedAt }) => (
            <li key={id}>
              <div className="ticket-event" style={{ backgroundColor: artOf(order.title).deep }}>
                <Poster title={order.title} />
                <p>
                  <strong>{order.title}</strong>
                  <span>
                    {formatTime(order.startsAt)}, {formatDay(order.startsAt)}
                  </span>
                  <span>{order.venueName}</span>
                </p>
              </div>
              <div className="ticket-code">
                <h2>Ghế {seatCode(seat)}</h2>
                {/* Nền trắng và lề rộng bốn ô là để máy quét nhận ra mã. */}
                <QRCodeSVG
                  value={qrToken}
                  size={208}
                  level="M"
                  marginSize={4}
                  title={`Mã QR của vé ghế ${seatCode(seat)}`}
                />
                <p>
                  Vé số {id}, {formatMoney(price - discount)}
                </p>
                {usedAt && (
                  <p>
                    <strong>Đã dùng</strong> lúc {formatExactWhen(usedAt)}
                  </p>
                )}
                {/* Camera ở cửa không đọc được mã QR thì nhân viên gõ dòng này. */}
                <p className="ticket-token">{qrToken}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p>
        Đơn số {order.id}
        {(tickets.length > 1 || order.discountCode) && `, tổng cộng ${formatMoney(order.total)}`}
        {order.discountCode &&
          `, đã giảm ${formatMoney(order.discount)} nhờ mã ${order.discountCode}`}
      </p>
      <p className="screen-only">
        <Link to="/account">Tất cả vé của tôi</Link>
      </p>
    </main>
  )
}
