import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useAccount } from '../account/account'
import { ApiError } from '../api'
import { BackLink } from '../BackLink'
import type { CameFrom } from '../cameFrom'
import { formatWhen } from '../format'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { checkIn, fetchDoor, type Attendance, type CheckIn } from './checkIns'
import { CodeForm } from './CodeForm'
import { QrCamera } from './QrCamera'
import { ScanResult } from './ScanResult'

type Scan =
  | { kind: 'ready' }
  | { kind: 'checking' }
  | { kind: 'answered'; checkIn: CheckIn }
  | { kind: 'failed' }

/** Soát vé của một suất. */
export function CheckInPage() {
  const { id } = useParams<'id'>()
  const [door, retry] = useLoaded(fetchDoor, id!)
  const { account, setAccount, refreshAccount } = useAccount()
  const [scan, setScan] = useState<Scan>({ kind: 'ready' })
  const [latest, setLatest] = useState<Attendance | null>(null)
  const isChecking = useRef(false)
  const cameraRef = useRef<HTMLDivElement>(null)
  /** Ô nhập mã, nếu con trỏ đang ở đó lúc quét. */
  const typedInRef = useRef<HTMLInputElement>(null)
  usePageTitle(door.kind === 'loaded' ? `Soát vé ${door.value.session.title}` : 'Soát vé')

  if (door.kind === 'loading') return <Loading />
  if (door.kind === 'failed') {
    return <LoadFailed what="suất diễn" error={door.error} onRetry={retry} />
  }
  const { session, isEarly } = door.value
  const attendance = latest ?? door.value.attendance

  async function check(code: string) {
    // Camera và ô nhập mã có thể cùng báo một lúc.
    if (isChecking.current) return
    isChecking.current = true
    const focused = document.activeElement
    typedInRef.current =
      focused instanceof HTMLInputElement && focused.type === 'text' ? focused : null
    setScan({ kind: 'checking' })
    try {
      const answer = await checkIn(id!, code)
      setLatest(answer.attendance)
      setScan({ kind: 'answered', checkIn: answer })
    } catch (error) {
      setScan({ kind: 'failed' })
      // Quên người cũ thì RequireAccount đưa tới trang đăng nhập, xong lại về đây.
      if (error instanceof ApiError && error.status === 401) setAccount(null)
      // Vừa bị gỡ quyền, rồi đăng nhập lại ở tab khác. Hỏi lại thì RequireAccount báo không vào được.
      if (error instanceof ApiError && error.status === 403) refreshAccount().catch(() => {})
    } finally {
      isChecking.current = false
    }
  }

  function scanNext() {
    setScan({ kind: 'ready' })
    // Nút vừa bấm sắp biến mất, không đưa đi thì người dùng bàn phím bị ném về đầu trang. Máy quét cầm
    // tay thì gõ vào chỗ con trỏ đang đứng, nên phải về đúng ô nhập mã.
    const next = typedInRef.current ?? cameraRef.current
    next?.focus()
  }

  return (
    <main className="page check-in">
      <p>
        <BackLink to="/admin/check-in">Chọn suất khác</BackLink>
      </p>
      <h1>Soát vé: {session.title}</h1>
      <p>
        {formatWhen(session.startsAt)}, {session.venueName}
      </p>
      <p className="attendance">
        Đã vào <strong>{attendance.admitted}</strong> trên {attendance.tickets} vé
      </p>
      {isEarly && (
        <p className="simulation-note">
          Suất này còn lâu mới diễn. Quét thử bây giờ thì vé vẫn bị tính là đã dùng.
        </p>
      )}
      <div className="scanner" ref={cameraRef} tabIndex={-1}>
        <QrCamera isPaused={scan.kind !== 'ready'} onCode={(code) => void check(code)} />
        <div className="scan-answer" aria-live="assertive">
          {scan.kind === 'checking' && <p>Đang kiểm tra…</p>}
          {scan.kind === 'answered' && <ScanResult checkIn={scan.checkIn} />}
          {scan.kind === 'failed' && (
            <div className="scan-result">
              <h2>Chưa kiểm tra được</h2>
              <p>
                Mất kết nối nên chưa rõ vé đã được ghi là đã dùng chưa. Hãy quét lại vé này. Nếu máy
                báo vé vừa dùng đúng lúc nãy thì đó là lần quét này.
              </p>
            </div>
          )}
        </div>
        {(scan.kind === 'answered' || scan.kind === 'failed') && (
          <button type="button" className="primary" onClick={scanNext}>
            Quét vé tiếp
          </button>
        )}
      </div>
      <h2>Cách khác</h2>
      <CodeForm isChecking={scan.kind === 'checking'} onCode={(code) => void check(code)} />
      <h2>Quét nhầm?</h2>
      {account?.role === 'ADMIN' ? (
        <p>
          <Link
            to={`/admin/check-in/${id}/returns`}
            state={{ from: `/admin/check-in/${id}`, isPrevious: true } satisfies CameFrom}
          >
            Trả vé về chưa dùng
          </Link>
        </p>
      ) : (
        <p>Báo số vé cho quản trị để trả vé về chưa dùng.</p>
      )}
    </main>
  )
}
