import { Link } from 'react-router'
import { getJson } from '../api'
import { formatMoney, formatWhen } from '../format'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { ORDER_STATUS, seatCodes, type Order } from '../order/orders'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import type { EditableVenue } from './plan'

type AdminSession = {
  id: number
  title: string
  venueName: string
  startsAt: string
  status: 'ON_SALE' | 'CANCELLED'
  /** Giờ mở bán. `null` nếu không còn phải chờ. */
  opensAt: string | null
  availableSeats: number
  heldSeats: number
  soldSeats: number
  revenue: number
}

const ON_SALE = 'Đang bán'

const fetchAll = async (_: null, signal: AbortSignal) => {
  const [sessions, orders, venues] = await Promise.all([
    getJson<AdminSession[]>('/api/admin/sessions', signal),
    getJson<Order[]>('/api/admin/orders', signal),
    getJson<EditableVenue[]>('/api/admin/venues', signal),
  ])
  // Cùng một lúc với dữ liệu, để suất nào "đã diễn" không đổi giữa chừng khi trang vẽ lại.
  return { sessions, orders, venues, loadedAt: Date.now() }
}

/** Đơn và suất thì chỉ xem. Sơ đồ của sân tự dựng thì chỉnh được ở `PlanPage`. */
export function AdminPage() {
  const [data, retry] = useLoaded(fetchAll, null)
  usePageTitle('Quản trị')

  if (data.kind === 'loading') return <Loading />
  if (data.kind === 'failed') {
    return <LoadFailed what="trang quản trị" error={data.error} onRetry={retry} />
  }
  const { sessions, orders, venues, loadedAt } = data.value
  const statusOf = ({ status, startsAt, opensAt }: AdminSession) => {
    if (status === 'CANCELLED') return 'Đã huỷ'
    if (opensAt) return 'Chưa mở bán'
    return Date.parse(startsAt) <= loadedAt ? 'Đã diễn' : ON_SALE
  }
  return (
    <main className="page wide">
      <h1>Quản trị</h1>
      <p className="plan-actions">
        <Link to="/admin/events" className="button">
          Sự kiện và suất diễn
        </Link>
        <Link to="/admin/stats" className="button">
          Thống kê bán vé
        </Link>
        <Link to="/admin/check-in" className="button">
          Soát vé ở cửa
        </Link>
        <Link to="/admin/queues" className="button">
          Hàng chờ
        </Link>
        <Link to="/admin/discounts" className="button">
          Mã giảm giá
        </Link>
        <Link to="/admin/staff" className="button">
          Nhân viên soát vé
        </Link>
      </p>

      {venues.length > 0 && (
        <>
          <h2>Chỉnh sơ đồ sân</h2>
          <ul className="link-rows">
            {venues.map((venue) => (
              <li key={venue.code}>
                <Link to={`/admin/venues/${venue.code}`}>
                  <strong>{venue.name}</strong>
                  <span>{venue.seatCount.toLocaleString('vi-VN')} ghế</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 id="orders">Đơn hàng</h2>
      {orders.length === 0 ? (
        <p>Chưa có đơn nào.</p>
      ) : (
        <div className="table-scroller" role="region" aria-labelledby="orders" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">Đơn</th>
                <th scope="col">Người mua</th>
                <th scope="col">Sự kiện</th>
                <th scope="col">Suất</th>
                <th scope="col">Ghế</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Tổng tiền</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id}>
                  <th scope="row">{order.id}</th>
                  <td>{order.email}</td>
                  <td>{order.title}</td>
                  <td>{formatWhen(order.startsAt)}</td>
                  <td className="is-long">{seatCodes(order.seats)}</td>
                  <td>
                    <Status text={ORDER_STATUS[order.status]} isUsual={order.status === 'PAID'} />
                  </td>
                  <td>
                    {formatMoney(order.total)}
                    {order.discountCode && (
                      <small>
                        đã giảm {formatMoney(order.discount)}, mã {order.discountCode}
                      </small>
                    )}
                    {order.refunded > 0 && <small>đã hoàn {formatMoney(order.refunded)}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 id="sessions">Suất diễn</h2>
      <p>Các suất sắp tới và trong bảy ngày qua.</p>
      <div className="table-scroller" role="region" aria-labelledby="sessions" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col">Sự kiện</th>
              <th scope="col">Suất</th>
              <th scope="col">Phòng</th>
              <th scope="col">Trạng thái</th>
              <th scope="col">Còn trống</th>
              <th scope="col">Đang giữ</th>
              <th scope="col">Đã bán</th>
              <th scope="col">Doanh thu</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((session) => (
              <tr key={session.id}>
                <th scope="row">{session.title}</th>
                <td>{formatWhen(session.startsAt)}</td>
                <td>{session.venueName}</td>
                <td>
                  <Status text={statusOf(session)} isUsual={statusOf(session) === ON_SALE} />
                </td>
                <td>{session.availableSeats}</td>
                <td>{session.heldSeats}</td>
                <td>{session.soldSeats}</td>
                <td>{formatMoney(session.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  )
}

/** Dòng nào cũng ghi "Đã thanh toán" thì không ai đọc nữa, nên chỉ hiện chữ ở dòng khác thường. */
function Status({ text, isUsual }: { text: string; isUsual: boolean }) {
  return <span className={isUsual ? 'visually-hidden' : 'is-unusual'}>{text}</span>
}
