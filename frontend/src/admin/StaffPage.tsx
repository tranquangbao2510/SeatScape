import { useRef, useState, type SubmitEvent } from 'react'
import { Link } from 'react-router'
import { useAccount } from '../account/account'
import { ApiError } from '../api'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { fetchStaff, grantStaff, revokeStaff, type StaffMember } from './staff'

type Message = { text: string; isError: boolean }

function explain(error: unknown): string {
  const status = error instanceof ApiError ? error.status : null
  if (status === 404) {
    return 'Chưa có tài khoản nào dùng email này. Nhân viên phải tự tạo tài khoản trước.'
  }
  if (status === 409) return 'Đây là tài khoản quản trị, vốn đã soát vé được.'
  if (status === 400) return 'Email này chưa đúng. Hãy kiểm tra lại.'
  return 'Không gọi được máy chủ. Hãy thử lại.'
}

/** Cấp và gỡ quyền soát vé. */
export function StaffPage() {
  const [loaded, retry] = useLoaded(fetchStaff, null)
  const { setAccount } = useAccount()
  /** Danh sách sau lần sửa gần nhất, `null` là chưa sửa gì. */
  const [latest, setLatest] = useState<StaffMember[] | null>(null)
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState<Message | null>(null)
  const [isSending, setIsSending] = useState(false)
  const listHeadingRef = useRef<HTMLHeadingElement>(null)
  usePageTitle('Nhân viên soát vé')

  if (loaded.kind === 'loading') return <Loading />
  if (loaded.kind === 'failed') {
    return <LoadFailed what="danh sách nhân viên" error={loaded.error} onRetry={retry} />
  }
  const staff = latest ?? loaded.value

  /** Trả về `true` nếu đã xong. */
  async function change(send: () => Promise<StaffMember[]>, done: string) {
    setMessage(null)
    setIsSending(true)
    try {
      setLatest(await send())
      setMessage({ text: done, isError: false })
      return true
    } catch (error) {
      setMessage({ text: explain(error), isError: true })
      if (error instanceof ApiError && error.status === 401) setAccount(null)
      return false
    } finally {
      setIsSending(false)
    }
  }

  async function grant(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const typed = email.trim()
    if (!typed) {
      setMessage({ text: 'Nhập email của nhân viên.', isError: true })
      return
    }
    const done = `${typed} soát vé được rồi. Người này phải đăng nhập lại, rồi vào Tài khoản, Soát vé.`
    if (await change(() => grantStaff(typed), done)) setEmail('')
  }

  async function revoke(member: StaffMember) {
    const done = `Đã gỡ quyền của ${member.email}.`
    // Nút vừa bấm biến mất, không đưa đi thì người dùng bàn phím bị ném về đầu trang.
    if (await change(() => revokeStaff(member.id), done)) listHeadingRef.current?.focus()
  }

  return (
    <main className="page narrow">
      <p>
        <Link to="/admin">Quản trị</Link>
      </p>
      <h1>Nhân viên soát vé</h1>
      <p>Chỉ soát được vé, không xem được doanh thu, đơn hàng và không chỉnh được sơ đồ.</p>
      <form className="account-form" noValidate onSubmit={grant}>
        <div className="form-field">
          <label htmlFor="staff-email">Email nhân viên đã tạo tài khoản</label>
          <input
            id="staff-email"
            type="email"
            autoComplete="off"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <button type="submit" className="primary" disabled={isSending}>
          Cấp quyền
        </button>
      </form>
      {message && <p role={message.isError ? 'alert' : 'status'}>{message.text}</p>}

      <h2 ref={listHeadingRef} tabIndex={-1}>
        Đang có quyền
      </h2>
      {staff.length === 0 ? (
        <p>Chưa có ai.</p>
      ) : (
        <ul className="staff-list">
          {staff.map((member) => (
            <li key={member.id}>
              <span>{member.email}</span>
              <button
                type="button"
                aria-label={`Gỡ quyền của ${member.email}`}
                disabled={isSending}
                onClick={() => void revoke(member)}
              >
                Gỡ quyền
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
