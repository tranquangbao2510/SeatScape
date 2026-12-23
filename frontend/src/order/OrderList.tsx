import { useEffect } from 'react'
import { Link } from 'react-router'
import { useAccount } from '../account/account'
import { ApiError } from '../api'
import { formatMoney, formatWhen } from '../format'
import { useLoaded } from '../useLoaded'
import { Poster } from '../event/Poster'
import { fetchMyOrders, ORDER_STATUS, seatCodes, type Order } from './orders'

/** Các đơn của mình, mới nhất lên trước. Lỗi thì chỉ phần này báo, phần còn lại của trang vẫn dùng được. */
export function OrderList() {
  const [orders, retry] = useLoaded(fetchMyOrders, null)
  const { setAccount } = useAccount()
  const isLoggedOut =
    orders.kind === 'failed' && orders.error instanceof ApiError && orders.error.status === 401

  useEffect(() => {
    if (isLoggedOut) setAccount(null)
  }, [isLoggedOut, setAccount])

  if (orders.kind === 'loading') return <p>Đang tải vé…</p>
  if (orders.kind === 'failed') {
    return (
      <>
        <p role="alert">Không tải được vé.</p>
        <button type="button" onClick={retry}>
          Tải lại
        </button>
      </>
    )
  }
  if (orders.value.length === 0) return <p>Chưa có vé nào.</p>
  const tickets = orders.value.filter(({ status }) => status === 'PAID')
  const others = orders.value.filter(({ status }) => status !== 'PAID')
  return (
    <>
      {tickets.length > 0 ? <Orders orders={tickets} /> : <p>Chưa có vé nào.</p>}
      {others.length > 0 && (
        <>
          <h2>Đơn chưa mua được</h2>
          <p>Các đơn này không có vé, và không có tiền nào bị trừ.</p>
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
                Ghế {seatCodes(order.seats)}, {formatMoney(order.total)}
              </span>
              <span className="order-status">{ORDER_STATUS[order.status]}</span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
