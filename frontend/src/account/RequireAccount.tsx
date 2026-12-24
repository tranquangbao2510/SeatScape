import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { Loading } from '../Loading'
import { NoPermission } from '../NoPermission'
import { useAccount, type Account } from './account'

type Props = {
  /** Vai trò được vào trang này. Quản trị thì trang nào cũng vào được. */
  role?: Account['role']
  children: ReactNode
}

/**
 * Chưa đăng nhập thì đưa tới trang đăng nhập rồi quay lại. Chỉ để dẫn đường cho người dùng: chặn thật
 * sự là việc của backend.
 */
export function RequireAccount({ role, children }: Props) {
  const { account } = useAccount()
  const { pathname, search } = useLocation()

  if (account === undefined) return <Loading />
  if (account === null) return <Navigate to="/login" state={{ from: pathname + search }} replace />
  if (role && account.role !== role && account.role !== 'ADMIN') return <NoPermission />
  return children
}
