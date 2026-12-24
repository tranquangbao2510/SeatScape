import { useEffect, useRef, useState, type ReactNode, type SubmitEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { ApiError } from '../api'
import type { CameFrom } from '../cameFrom'
import { formatWait } from '../format'
import { usePageTitle } from '../usePageTitle'
import { logIn, register, useAccount } from './account'

const MIN_PASSWORD_LENGTH = 8
/** Backend băm bằng bcrypt, chỉ nhận tới chừng này byte. Chữ có dấu tính hơn một byte. */
const MAX_PASSWORD_BYTES = 72

type Problems = { email?: string; password?: string }

/** Tự nhắc bằng tiếng Việt, vì lời nhắc của trình duyệt theo ngôn ngữ của trình duyệt. */
function check(email: string, password: string, isNew: boolean): Problems {
  const problems: Problems = {}
  if (!email) problems.email = 'Nhập email của bạn.'
  else if (!/^[^\s@]+@[^\s@]+$/.test(email)) {
    problems.email = 'Email chưa đúng, phải có dạng ten@example.com.'
  }
  if (!password) problems.password = 'Nhập mật khẩu.'
  else if (isNew && password.length < MIN_PASSWORD_LENGTH) {
    problems.password = `Mật khẩu cần ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`
  } else if (isNew && new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    problems.password = 'Mật khẩu dài quá. Hãy dùng câu ngắn hơn.'
  }
  return problems
}

/** Kèm theo khi đổi giữa hai trang, để khỏi gõ lại email. */
type FormState = CameFrom & { email?: string }

function explain(error: unknown, isNew: boolean): string {
  if (error instanceof ApiError && error.status === 429) {
    const reason = isNew
      ? 'Có quá nhiều tài khoản vừa được tạo từ mạng này'
      : 'Đã nhập sai mật khẩu quá nhiều lần'
    return `${reason}. Hãy thử lại sau ${formatWait(error.retryAfter)}.`
  }
  const status = error instanceof ApiError ? error.status : null
  if (status === 401) return 'Email hoặc mật khẩu không đúng.'
  if (status === 409) return 'Email này đã có tài khoản. Hãy đăng nhập.'
  if (status === 400) return 'Email này không dùng được. Hãy kiểm tra lại.'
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
  const state = useLocation().state as FormState | null
  const [email, setEmail] = useState(state?.email ?? '')
  const [problems, setProblems] = useState<Problems>({})
  const [showsPassword, setShowsPassword] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  usePageTitle(title)

  // Đưa tới ô đầu tiên phải sửa. Trình đọc màn hình đọc luôn lời nhắc gắn với ô đó.
  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [problems])

  if (account) return <LeaveForm state={state} />

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const password = String(new FormData(event.currentTarget).get('password'))
    const found = check(email.trim(), password, isNew)
    setProblems(found)
    if (found.email || found.password) return
    setError(null)
    setIsSending(true)
    try {
      if (isNew) await register(email.trim(), password)
      setAccount(await logIn(email.trim(), password))
    } catch (e) {
      setError(explain(e, isNew))
      setIsSending(false)
    }
  }

  return (
    <main className="page narrow">
      <h1>{title}</h1>
      <form ref={formRef} className="account-form" noValidate onSubmit={submit}>
        <Field id="email" label="Email" problem={problems.email}>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            aria-invalid={problems.email !== undefined}
            aria-describedby={problems.email && 'email-problem'}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field id="password" label="Mật khẩu" problem={problems.password}>
          <div className="password-row">
            <input
              id="password"
              name="password"
              type={showsPassword ? 'text' : 'password'}
              autoComplete={isNew ? 'new-password' : 'current-password'}
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={problems.password !== undefined}
              aria-describedby={
                problems.password ? 'password-problem' : isNew ? 'password-rule' : undefined
              }
            />
            <button type="button" onClick={() => setShowsPassword(!showsPassword)}>
              {showsPassword ? 'Ẩn' : 'Hiện'}
              <span className="visually-hidden"> mật khẩu</span>
            </button>
          </div>
        </Field>
        {isNew && !problems.password && (
          <p id="password-rule">Ít nhất {MIN_PASSWORD_LENGTH} ký tự.</p>
        )}
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={isSending}>
          {title}
        </button>
      </form>
      <p>
        {isNew ? 'Đã có tài khoản? ' : 'Chưa có tài khoản? '}
        <Link
          to={isNew ? '/login' : '/register'}
          state={{ ...state, email: email.trim() } satisfies FormState}
          replace
        >
          {isNew ? 'Đăng nhập' : 'Tạo tài khoản'}
        </Link>
      </p>
    </main>
  )
}

type FieldProps = { id: string; label: string; problem: string | undefined; children: ReactNode }

function Field({ id, label, problem, children }: FieldProps) {
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      {children}
      {problem && (
        <p id={`${id}-problem`} className="field-problem">
          {problem}
        </p>
      )}
    </div>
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
