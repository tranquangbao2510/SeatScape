import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { ApiError } from '../api'
import type { CameFrom } from '../cameFrom'
import { formatWait } from '../format'
import { usePageTitle } from '../usePageTitle'
import { logIn, register, useAccount } from './account'

const MIN_PASSWORD_LENGTH = 8

function explain(error: unknown): string {
  if (error instanceof ApiError && error.status === 429) {
    return `Đã nhập sai mật khẩu quá nhiều lần. Hãy thử lại sau ${formatWait(error.retryAfter)}.`
  }
  const status = error instanceof ApiError ? error.status : null
  if (status === 401) return 'Email hoặc mật khẩu không đúng.'
  if (status === 409) return 'Email này đã có tài khoản. Hãy đăng nhập.'
  if (status === 400) return 'Email không hợp lệ hoặc mật khẩu quá dài.'
  return 'Không gọi được máy chủ. Hãy thử lại sau.'
}

/** Trang đăng nhập và trang đăng ký. Đăng ký xong thì vào luôn, khỏi gõ lại. */
export function AccountForm({ mode }: { mode: 'login' | 'register' }) {
  const isNew = mode === 'register'
  const title = isNew ? 'Tạo tài khoản' : 'Đăng nhập'
  const { account, setAccount } = useAccount()
  const [error, setError] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  // Chỉ nhận từ trang khác trong app, không lấy từ địa chỉ, để không ai gài link dẫn ra ngoài.
  const state = useLocation().state as CameFrom | null
  usePageTitle(title)

  if (account) return <LeaveForm state={state} />

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email'))
    const password = String(form.get('password'))
    setError(null)
    setIsSending(true)
    try {
      if (isNew) await register(email, password)
      setAccount(await logIn(email, password))
    } catch (e) {
      setError(explain(e))
      setIsSending(false)
    }
  }

  return (
    <main className="page narrow">
      <h1>{title}</h1>
      <form className="account-form" onSubmit={submit}>
        <label>
          Email
          <input name="email" type="email" autoComplete="email" maxLength={254} required />
        </label>
        <label>
          Mật khẩu
          <input
            name="password"
            type="password"
            autoComplete={isNew ? 'new-password' : 'current-password'}
            minLength={isNew ? MIN_PASSWORD_LENGTH : undefined}
            aria-describedby={isNew ? 'password-rule' : undefined}
            required
          />
        </label>
        {isNew && <p id="password-rule">Ít nhất {MIN_PASSWORD_LENGTH} ký tự.</p>}
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={isSending}>
          {title}
        </button>
      </form>
      <p>
        {isNew ? 'Đã có tài khoản? ' : 'Chưa có tài khoản? '}
        <Link to={isNew ? '/login' : '/register'} state={state} replace>
          {isNew ? 'Đăng nhập' : 'Tạo tài khoản'}
        </Link>
      </p>
    </main>
  )
}

/** Về lại trang đang xem trước khi đăng nhập. */
function LeaveForm({ state }: { state: CameFrom | null }) {
  const navigate = useNavigate()
  const hasLeftRef = useRef(false)
  const isPrevious = state?.isPrevious === true

  // Mở lại trang đó lần nữa thì nó nằm hai lần trong lịch sử, bấm lùi một cái trông như bị đơ.
  useEffect(() => {
    // StrictMode chạy hiệu ứng hai lần, đừng lùi hai trang.
    if (!isPrevious || hasLeftRef.current) return
    hasLeftRef.current = true
    void navigate(-1)
  }, [isPrevious, navigate])

  return isPrevious ? null : <Navigate to={state?.from ?? '/'} replace />
}
