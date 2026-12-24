import { useState } from 'react'
import { Link } from 'react-router'
import { forgetSelections } from '../event/savedSelection'
import { OrderList } from '../order/OrderList'
import { fetchMyOrders } from '../order/orders'
import { Loading } from '../Loading'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { logOut, useAccount } from './account'

export function AccountPage() {
  const { account, setAccount } = useAccount()
  const [orders, retry] = useLoaded(fetchMyOrders, null)
  const [isLeaving, setIsLeaving] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  usePageTitle('Tài khoản')

  async function leave() {
    setHasFailed(false)
    setIsLeaving(true)
    try {
      await logOut()
    } catch {
      setHasFailed(true)
      setIsLeaving(false)
      return
    }
    forgetSelections()
    // RequireAccount thấy không còn ai đăng nhập thì tự đưa về trang đăng nhập.
    setAccount(null)
  }

  if (orders.kind === 'loading') return <Loading />
  return (
    <main className="page">
      <h1>Tài khoản</h1>
      <div className="account-bar">
        <p>{account?.email}</p>
        {account?.role === 'ADMIN' && <Link to="/admin">Trang quản trị</Link>}
        {account?.role === 'STAFF' && <Link to="/admin/check-in">Soát vé</Link>}
        <button type="button" disabled={isLeaving} onClick={leave}>
          Đăng xuất
        </button>
      </div>
      {hasFailed && <p role="alert">Chưa đăng xuất được. Hãy thử lại.</p>}
      <h2>Vé của tôi</h2>
      <OrderList orders={orders} onRetry={retry} />
    </main>
  )
}
