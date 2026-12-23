import { NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { useAccount } from './account/account'

/** Hai link ở góc phải trên của mọi trang. */
export function SiteLayout() {
  const { account } = useAccount()
  const { pathname, state } = useLocation()
  // Đăng nhập xong thì về lại trang đang xem. Đang ở trang đăng nhập sẵn thì giữ chỗ cũ.
  const isLoggingIn = pathname === '/login' || pathname === '/register'
  const loginState: unknown = isLoggingIn ? state : { from: pathname }
  return (
    <>
      <nav className="site-nav" aria-label="Trang chính">
        <NavLink to="/" end>
          Sự kiện
        </NavLink>
        {account === null && (
          <NavLink to="/login" state={loginState}>
            Đăng nhập
          </NavLink>
        )}
        {account && <NavLink to="/account">Tài khoản</NavLink>}
      </nav>
      <Outlet />
      <ScrollRestoration />
    </>
  )
}
