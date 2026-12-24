import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { useAccount } from './account/account'
import type { CameFrom } from './cameFrom'
import { APP_NAME } from './config'
import { HoldReminder } from './event/HoldReminder'

/** Thanh trên cùng của mọi trang. Ở trang chọn ghế thì chỉ còn các link ở góc phải, nhường chỗ cho phòng. */
export function SiteLayout() {
  const { account } = useAccount()
  const { pathname, state } = useLocation()
  // Đăng nhập xong thì về lại trang đang xem. Đang ở trang đăng nhập sẵn thì giữ chỗ cũ.
  const isLoggingIn = pathname === '/login' || pathname === '/register'
  const loginState = isLoggingIn
    ? (state as CameFrom | null)
    : ({ from: pathname, isPrevious: true } satisfies CameFrom)
  return (
    <>
      <header className="site-bar">
        <Link className="brand" to="/">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 11V6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v5a3 3 0 0 0-3 3H8a3 3 0 0 0-3-3Z" />
            <path d="M2 14a2 2 0 1 1 4 0v2h12v-2a2 2 0 1 1 4 0v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z" />
          </svg>
          {APP_NAME}
        </Link>
        <nav className="site-nav" aria-label="Trang chính">
          <NavLink to="/" end>
            Sự kiện
          </NavLink>
          {account === undefined && (
            // Chừa sẵn chỗ cho link này, không thì link bên cạnh bị đẩy đi lúc biết ai đang đăng nhập.
            <span className="nav-pending" aria-hidden="true" />
          )}
          {account === null && (
            <NavLink to="/login" state={loginState}>
              Đăng nhập
            </NavLink>
          )}
          {account && <NavLink to="/account">Tài khoản</NavLink>}
        </nav>
      </header>
      {/* Đổi người thì dựng lại từ đầu, để không thoáng thấy dòng nhắc của người trước. */}
      <HoldReminder key={account?.email} />
      <Outlet />
      {/* Hai màn chờ, chỉ hiện khi trang đang tải. Xem Loading và RoomLoading. */}
      <div className="loading-bars page" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} />
        ))}
      </div>
      <p className="loading-room" aria-hidden="true">
        Đang tải khán phòng…
      </p>
      <ScrollRestoration />
    </>
  )
}
