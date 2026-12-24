import { QRCodeSVG } from 'qrcode.react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { Poster } from '../event/Poster'
import { artOf } from '../event/posters/art'
import { formatDay, formatExactWhen, formatMoney, formatTime, formatWhen } from '../format'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { seatCode } from '../venue/seatSelection'
import { CancelTickets } from './CancelTickets'
import { fetchOrder, seatCodes, type Order, type OrderWithTickets } from './orders'

const NO_TICKET: Record<Exclude<Order['status'], 'PAID' | 'CANCELLED'>, string> = {
  PENDING: 'Đơn này đang chờ thanh toán.',
  FAILED: 'Thanh toán bị từ chối nên đơn này không có vé.',
  EXPIRED: 'Quá thời gian thanh toán nên các ghế đã được trả lại. Đơn này không có vé.',
}

/** Một đơn của mình, và các vé nếu đã trả tiền. */
export function OrderPage() {
  const { id } = useParams<'id'>()
  const [data, retry] = useLoaded(fetchOrder, id!)
  usePageTitle(data.kind === 'loaded' ? `Vé ${data.value.order.title}` : undefined)

  if (data.kind === 'loading') return <Loading />
  if (data.kind === 'failed') return <LoadFailed what="đơn" error={data.error} onRetry={retry} />
  return <OrderDetails key={data.value.order.id} loaded={data.value} />
}

function OrderDetails({ loaded }: { loaded: OrderWithTickets }) {
  // Huỷ vé xong thì backend trả về đơn mới, khỏi tải lại trang.
  const [current, setCurrent] = useState(loaded)
  const { order, tickets, cancelledTickets } = current
  const isNew = (useLocation().state as { isNew?: boolean } | null)?.isNew
  const isPartlyRefunded = order.status === 'PAID' && order.refunded > 0
  const headingRef = useRef<HTMLHeadingElement>(null)

  // Vừa trả tiền xong thì nút đã bấm không còn nữa, nên đưa người dùng bàn phím và trình đọc màn hình
  // tới đây.
  useEffect(() => {
    if (isNew) headingRef.current?.focus()
  }, [isNew])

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
          {order.status === 'CANCELLED' ? (
            <Refunded order={order} />
          ) : (
            <p>{NO_TICKET[order.status]}</p>
          )}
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
      <CancelTickets data={current} onChange={setCurrent} />
      {cancelledTickets.length > 0 && (
        <section className="screen-only">
          <h2>Vé đã huỷ</h2>
          <ul className="cancelled-tickets">
            {cancelledTickets.map(({ id, seat, refund, cancelledAt }) => (
              <li key={id}>
                <strong>Ghế {seatCode(seat)}</strong>, vé số {id}: hoàn {formatMoney(refund)} lúc{' '}
                {formatWhen(cancelledAt)}
              </li>
            ))}
          </ul>
        </section>
      )}
      <p>
        Đơn số {order.id}
        {(tickets.length > 1 || order.discountCode || isPartlyRefunded) &&
          `, tổng cộng ${formatMoney(order.total)}`}
        {order.discountCode &&
          `, đã giảm ${formatMoney(order.discount)} nhờ mã ${order.discountCode}`}
        {isPartlyRefunded && `, đã hoàn ${formatMoney(order.refunded)}`}
      </p>
      <p className="screen-only">
        <Link to="/account">Tất cả vé của tôi</Link>
      </p>
    </main>
  )
}

/** Đơn không còn vé nào: ai huỷ, vì sao, và tiền đã hoàn. */
function Refunded({ order }: { order: Order }) {
  return (
    <>
      {order.cancelReason === null ? (
        <p>Bạn đã huỷ hết vé của đơn này.</p>
      ) : (
        <p>
          <strong>Ban tổ chức đã huỷ suất diễn này.</strong> Lý do: {order.cancelReason}
        </p>
      )}
      <p>
        Đã hoàn {formatMoney(order.refunded)} (mô phỏng).
        {order.discountCode && ` Mã ${order.discountCode} được trả lại lượt dùng.`}
      </p>
    </>
  )
}
