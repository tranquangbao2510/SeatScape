import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { useAccount } from './account/account'
import { ApiError } from './api'
import { HealthStatus } from './health/HealthStatus'
import { NoPermission } from './NoPermission'

type Props = { what: string; error: unknown; onRetry: () => void }

/** Báo không tải được `what`, ví dụ "khán phòng", kèm việc người dùng làm được tiếp theo. */
export function LoadFailed({ what, error, onRetry }: Props) {
  const { pathname, search } = useLocation()
  const { setAccount } = useAccount()
  const status = error instanceof ApiError ? error.status : null

  useEffect(() => {
    // Quên người cũ ngay, để cả app cùng biết là phải đăng nhập lại.
    if (status === 401) setAccount(null)
  }, [status, setAccount])

  if (status === 404 || status === 400) {
    return (
      <main className="notice">
        <h1>Không tìm thấy {what}</h1>
        <Link to="/">Xem các sự kiện đang mở bán</Link>
      </main>
    )
  }
  if (status === 401) {
    return (
      <main className="notice">
        <h1>Phiên đăng nhập đã hết</h1>
        <Link to="/login" state={{ from: pathname + search }}>
          Đăng nhập lại
        </Link>
      </main>
    )
  }
  if (status === 403) return <NoPermission />
  return (
    <main className="notice">
      <h1>Không tải được {what}</h1>
      <HealthStatus />
      <button type="button" onClick={onRetry}>
        Tải lại
      </button>
    </main>
  )
}
