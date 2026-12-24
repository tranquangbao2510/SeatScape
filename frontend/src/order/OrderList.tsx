import { useEffect } from 'react'
import { Link } from 'react-router'
import { useAccount } from '../account/account'
import { ApiError } from '../api'
import { formatMoney, formatWhen } from '../format'
import type { Loaded } from '../useLoaded'
import { Poster } from '../event/Poster'
import { ORDER_STATUS, seatCodes, type Order } from './orders'

type Props = {
  orders: Exclude<Loaded<Order[]>, { kind: 'loading' }>
  onRetry: () => void
}

/** Các đơn của mình, mới nhất lên trước. Lỗi thì chỉ phần này báo, phần còn lại của trang vẫn dùng được. */
export function OrderList({ orders, onRetry }: Props) {
  const { setAccount } = useAccount()
  const isLoggedOut =
    orders.kind === 'failed' && orders.error instanceof ApiError && orders.error.status === 401

  useEffect(() => {
    if (isLoggedOut) setAccount(null)
  }, [isLoggedOut, setAccount])

  if (orders.kind === 'failed') {
    return (
      <>
        <p role="alert">Không tải được vé.</p>
        <button type="button" onClick={onRetry}>
          Tải lại
        </button>
      </>
    )
  }
  if (orders.value.length === 0) return <p>Chưa có vé nào.</p>
  const tickets = orders.value.filter(({ status }) => status === 'PAID')
  const cancelled = orders.value.filter(({ status }) => status === 'CANCELLED')
  const others = orders.value.filter(({ status }) => status !== 'PAID' && status !== 'CANCELLED')
  return (
    <>
      {tickets.length > 0 ? <Orders orders={tickets} /> : <p>Chưa có vé nào.</p>}
      {cancelled.length > 0 && (
        <>
          <h2>Vé đã huỷ</h2>
          <Orders orders={cancelled} />
        </>
      )}
      {others.length > 0 && (
        <>
          <h2>Đơn chưa mua được</h2>
          <p>Không có tiền nào bị trừ.</p>
          <Orders orders={others} />
        </>
      )}
    </>
  )
}

function Orders({ orders }: { orders: Order[] }) {
  return (
    <ul className="order-list">
      {orders.map((order) => {
        const isPaid = order.status === 'PAID'
        return (
          <li key={order.id}>
            <Link to={`/orders/${order.id}`} className={isPaid ? 'is-ticket' : undefined}>
              {isPaid && <Poster title={order.title} />}
              <strong>{order.title}</strong>
              <span>
                {formatWhen(order.startsAt)}, {order.venueName}
              </span>
              <span>
                Ghế {seatCodes(order.seats)}
                {order.status !== 'CANCELLED' && `, ${formatMoney(order.total - order.refunded)}`}
              </span>
              {order.status === 'CANCELLED' ? (
                <span>
                  {order.cancelReason === null ? 'Bạn đã huỷ' : 'Ban tổ chức huỷ suất'}, hoàn{' '}
                  {formatMoney(order.refunded)} (mô phỏng)
                </span>
              ) : (
                !isPaid && <span>{ORDER_STATUS[order.status]}</span>
              )}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
