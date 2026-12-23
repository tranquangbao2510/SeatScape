import { useEffect, useState, type ReactNode } from 'react'
import { AccountContext, fetchAccount, type Account } from './account'

/** Hỏi backend một lần xem ai đang đăng nhập, rồi cho mọi trang dùng chung. */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>()

  useEffect(() => {
    // Đăng nhập xong trước khi câu này trả lời thì giữ người vừa đăng nhập.
    const answer = (found: Account | null) =>
      setAccount((current) => (current === undefined ? found : current))
    fetchAccount().then(answer, () => answer(null))
  }, [])

  return <AccountContext value={{ account, setAccount }}>{children}</AccountContext>
}
