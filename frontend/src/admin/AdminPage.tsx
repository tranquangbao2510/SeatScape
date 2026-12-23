import { getJson } from '../api'
import { formatDay, formatMoney, formatTime } from '../format'
import { LoadFailed } from '../LoadFailed'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'

type AdminSession = {
  id: number
  title: string
  venueName: string
  startsAt: string
  status: 'ON_SALE' | 'CANCELLED'
  availableSeats: number
  heldSeats: number
  soldSeats: number
  revenue: number
}

type AdminOrder = {
  id: number
  email: string
  title: string
  venueName: string
  startsAt: string
  status: keyof typeof ORDER_STATUS
  total: number
  createdAt: string
}

const ORDER_STATUS = {
  PENDING: 'Chờ thanh toán',
  PAID: 'Đã thanh toán',
  FAILED: 'Thanh toán lỗi',
  EXPIRED: 'Quá hạn',
}

const fetchAll = async (_: null, signal: AbortSignal) => {
  const [sessions, orders] = await Promise.all([
    getJson<AdminSession[]>('/api/admin/sessions', signal),
    getJson<AdminOrder[]>('/api/admin/orders', signal),
  ])
  // Cùng một lúc với dữ liệu, để suất nào "đã diễn" không đổi giữa chừng khi trang vẽ lại.
  return { sessions, orders, loadedAt: Date.now() }
}

const when = (iso: string) => `${formatTime(iso)}, ${formatDay(iso)}`

/** Chỉ xem, chưa sửa được gì. */
export function AdminPage() {
  const [data, retry] = useLoaded(fetchAll, null)
  usePageTitle('Quản trị')

  if (data.kind === 'loading') return <main className="notice">Đang tải…</main>
  if (data.kind === 'failed') {
    return <LoadFailed what="trang quản trị" error={data.error} onRetry={retry} />
  }
  const { sessions, orders, loadedAt } = data.value
  const statusOf = ({ status, startsAt }: AdminSession) => {
    if (status === 'CANCELLED') return 'Đã huỷ'
    return Date.parse(startsAt) <= loadedAt ? 'Đã diễn' : 'Đang bán'
  }
  return (
    <main className="page wide">
      <h1>Quản trị</h1>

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
                  <td>{when(order.startsAt)}</td>
                  <td>{ORDER_STATUS[order.status]}</td>
                  <td>{formatMoney(order.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 id="sessions">Suất diễn</h2>
      <p>Gồm các suất sắp tới và các suất trong bảy ngày qua.</p>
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
                <td>{when(session.startsAt)}</td>
                <td>{session.venueName}</td>
                <td>{statusOf(session)}</td>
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
