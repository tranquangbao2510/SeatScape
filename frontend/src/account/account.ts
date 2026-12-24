import { createContext, useContext } from 'react'
import { getJson, post } from '../api'

export type Account = { email: string; role: 'USER' | 'STAFF' | 'ADMIN' }

/** Có hạn chờ, vì trang chọn ghế dừng cập nhật tình trạng ghế cho tới khi có câu trả lời. */
export const fetchAccount = async () =>
  (await getJson<{ user: Account | null }>('/api/auth/me', AbortSignal.timeout(10_000))).user

export async function logIn(email: string, password: string): Promise<Account> {
  const response = await post('/api/auth/login', new URLSearchParams({ email, password }))
  return (await response.json()) as Account
}

export const register = (email: string, password: string) =>
  post('/api/auth/register', { email, password })

export const logOut = () => post('/api/auth/logout')

type AccountState = {
  /** `null` là chưa đăng nhập, `undefined` là chưa hỏi xong backend. */
  account: Account | null | undefined
  setAccount: (account: Account | null) => void
  /** Hỏi lại backend ai đang đăng nhập, vì có thể vừa đăng xuất hay đổi người ở tab khác. */
  refreshAccount: () => Promise<Account | null>
}

export const AccountContext = createContext<AccountState | null>(null)

export function useAccount(): AccountState {
  const state = useContext(AccountContext)
  if (!state) throw new Error('useAccount needs an AccountProvider')
  return state
}
