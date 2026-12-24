import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AccountContext, fetchAccount, type Account } from './account'

/** Hỏi backend lúc mở app xem ai đang đăng nhập, rồi cho mọi trang dùng chung. */
export function AccountProvider({ children }: { children: ReactNode }) {
  const [account, setKnownAccount] = useState<Account | null>()
  /** Tăng lên mỗi lần đăng nhập, đăng xuất hay hỏi lại, để bỏ câu trả lời của lần hỏi cũ. */
  const changesRef = useRef(0)

  useEffect(() => {
    // Đăng nhập xong trước khi câu này trả lời thì giữ người vừa đăng nhập.
    const answer = (found: Account | null) =>
      setKnownAccount((current) => (current === undefined ? found : current))
    fetchAccount().then(answer, () => answer(null))
  }, [])

  const setAccount = useCallback((next: Account | null) => {
    changesRef.current += 1
    setKnownAccount(next)
  }, [])

  const refreshAccount = useCallback(async () => {
    const change = (changesRef.current += 1)
    const found = await fetchAccount()
    if (change === changesRef.current) setKnownAccount(found)
    return found
  }, [])

  return <AccountContext value={{ account, setAccount, refreshAccount }}>{children}</AccountContext>
}
