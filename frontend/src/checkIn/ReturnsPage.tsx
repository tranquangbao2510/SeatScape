import { useRef, useState, type SubmitEvent } from 'react'
import { useParams } from 'react-router'
import { useAccount } from '../account/account'
import { ApiError } from '../api'
import { BackLink } from '../BackLink'
import { formatExactWhen, formatWhen } from '../format'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { seatCode } from '../venue/seatSelection'
import { fetchReturns, findAdmissions, giveBack, type Admission, type DoorLog } from './returns'

/** Vé quét nhầm gần như luôn là vé vừa quét, nên không cần hiện hết. */
const MAX_SHOWN = 10

type Message = { text: string; isError: boolean }

function explain(error: unknown): string {
  const status = error instanceof ApiError ? error.status : null
  if (status === 409) return 'Vé này vừa đổi trạng thái. Hãy bấm Cập nhật rồi xem lại.'
  if (status === 400) return 'Lý do này chưa dùng được. Hãy viết lại.'
  return 'Không gọi được máy chủ. Hãy bấm Cập nhật để xem vé đã được trả chưa.'
}

/** Quản trị trả vé quét nhầm về chưa dùng, và xem lại ai đã trả vé nào. */
export function ReturnsPage() {
  const { id } = useParams<'id'>()
  const [loaded, reload] = useLoaded(fetchReturns, id!)
  const { setAccount } = useAccount()
  /** Danh sách sau lần trả gần nhất, `null` là chưa trả vé nào từ lúc tải. */
  const [latest, setLatest] = useState<DoorLog | null>(null)
  const [typed, setTyped] = useState('')
  /** Vé đang được hỏi lý do. */
  const [chosen, setChosen] = useState<Admission | null>(null)
  const [message, setMessage] = useState<Message | null>(null)
  const [isSending, setIsSending] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  usePageTitle('Trả vé quét nhầm')

  if (loaded.kind === 'loading') return <Loading />
  if (loaded.kind === 'failed') {
    return <LoadFailed what="các vé đã vào" error={loaded.error} onRetry={reload} />
  }
  const { session } = loaded.value
  const { admitted, returned } = latest ?? loaded.value.log
  const found = findAdmissions(admitted, typed)

  function update() {
    setLatest(null)
    setChosen(null)
    setMessage(null)
    reload()
  }

  async function submit(admission: Admission, reason: string) {
    setMessage(null)
    setIsSending(true)
    try {
      setLatest(await giveBack(id!, admission, reason))
      setChosen(null)
      setTyped('')
      setMessage({
        text: `Đã trả vé số ${admission.ticketId}, ghế ${seatCode(admission.seat)}. Vé này vào cửa lại được.`,
        isError: false,
      })
      // Dòng vừa bấm biến mất, không đưa đi thì người dùng bàn phím bị ném về đầu trang.
      searchRef.current?.focus()
    } catch (error) {
      setMessage({ text: explain(error), isError: true })
      if (error instanceof ApiError && error.status === 401) setAccount(null)
    } finally {
      setIsSending(false)
    }
  }

  return (
    <main className="page narrow">
      <p>
        <BackLink to={`/admin/check-in/${id}`}>Soát vé</BackLink>
      </p>
      <h1>Trả vé quét nhầm</h1>
      <p>
        {session.title}, {formatWhen(session.startsAt)}, {session.venueName}
      </p>
      <p>Trả rồi thì vé cho được một người nữa vào. Chỉ trả khi khách của vé đó còn ở ngoài cửa.</p>

      <div className="return-search">
        <label htmlFor="return-search">Số vé hoặc ghế</label>
        <input
          ref={searchRef}
          id="return-search"
          type="search"
          autoComplete="off"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
        />
        <button type="button" onClick={update} disabled={isSending}>
          Cập nhật
        </button>
      </div>
      {message && <p role={message.isError ? 'alert' : 'status'}>{message.text}</p>}

      <h2>Vé đã vào</h2>
      {found.length === 0 && (
        <p>{admitted.length === 0 ? 'Chưa có vé nào vào.' : 'Không có vé đã vào nào như vậy.'}</p>
      )}
      <ul className="return-list">
        {found.slice(0, MAX_SHOWN).map((admission) => (
          <li key={admission.ticketId}>
            <AdmissionText admission={admission} />
            {chosen?.ticketId === admission.ticketId ? (
              <ReasonForm
                isSending={isSending}
                onCancel={() => setChosen(null)}
                onSubmit={(reason) => void submit(admission, reason)}
              />
            ) : (
              <button
                type="button"
                aria-label={`Trả vé số ${admission.ticketId}`}
                disabled={isSending}
                onClick={() => setChosen(admission)}
              >
                Trả vé
              </button>
            )}
          </li>
        ))}
      </ul>
      {found.length > MAX_SHOWN && (
        <p>Còn {found.length - MAX_SHOWN} vé quét trước đó. Nhập số vé hoặc ghế để tìm.</p>
      )}

      {returned.length > 0 && (
        <>
          <h2>Đã trả</h2>
          <ul className="return-list">
            {returned.map(({ admission, returnedAt, returnedBy, reason }) => (
              <li key={`${admission.ticketId}/${admission.usedAt}`}>
                <div>
                  <AdmissionText admission={admission} />
                  <p>
                    {returnedBy} trả lúc {formatExactWhen(returnedAt)}. Lý do: {reason}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  )
}

function AdmissionText({ admission }: { admission: Admission }) {
  const { ticketId, seat, usedAt, usedBy } = admission
  return (
    <p>
      <strong>
        Vé số {ticketId}, ghế {seatCode(seat)}
      </strong>
      <br />
      Quét lúc {formatExactWhen(usedAt)}
      {usedBy && `, bởi ${usedBy}`}
    </p>
  )
}

type ReasonProps = {
  isSending: boolean
  onCancel: () => void
  onSubmit: (reason: string) => void
}

function ReasonForm({ isSending, onCancel, onSubmit }: ReasonProps) {
  const [reason, setReason] = useState('')

  function submit(event: SubmitEvent) {
    event.preventDefault()
    if (reason.trim() !== '') onSubmit(reason.trim())
  }

  return (
    <form onSubmit={submit}>
      <label htmlFor="return-reason">Vì sao trả?</label>
      <input
        id="return-reason"
        autoComplete="off"
        maxLength={200}
        required
        // Form chỉ hiện ra khi vừa bấm "Trả vé".
        autoFocus
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      <button type="submit" className="primary" disabled={isSending}>
        Trả về chưa dùng
      </button>
      <button type="button" onClick={onCancel} disabled={isSending}>
        Thôi
      </button>
    </form>
  )
}
