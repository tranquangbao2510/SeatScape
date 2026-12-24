import { useState, type SubmitEvent } from 'react'
import { useNavigate } from 'react-router'
import { useAccount } from '../account/account'
import { ApiError } from '../api'
import { FormField } from '../FormField'
import { formatMoney, formatWhen } from '../format'
import type { JustDone } from './EventEditPage'
import { cancelSession, explain, type ManagedSession } from './programme'

type Props = { eventId: number; session: ManagedSession }

/** Huỷ cả suất và hoàn tiền mô phỏng cho mọi vé. Không làm lại được nên phải ghi lý do rồi mới gửi. */
export function CancelSession({ eventId, session }: Props) {
  const { id, startsAt, soldSeats, revenue } = session
  const navigate = useNavigate()
  const { setAccount } = useAccount()
  const [isOpen, setIsOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [problem, setProblem] = useState<string>()
  const [error, setError] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (isSending) return
    setError(null)
    if (reason.trim() === '') {
      setProblem('Nhập lý do để khách biết.')
      return
    }
    setProblem(undefined)
    setIsSending(true)
    try {
      const { tickets, refunded } = await cancelSession(id, reason.trim())
      const refund =
        tickets > 0
          ? ` Đã hoàn ${formatMoney(refunded)} (mô phỏng) cho ${tickets.toLocaleString('vi-VN')} vé.`
          : ' Suất này chưa bán vé nào.'
      void navigate(`/admin/events/${eventId}`, {
        state: { done: `Đã huỷ suất ${formatWhen(startsAt)}.${refund}` } satisfies JustDone,
      })
    } catch (e) {
      setError(explain(e))
      if (e instanceof ApiError && e.status === 401) setAccount(null)
      setIsSending(false)
    }
  }

  if (!isOpen) {
    return (
      <p>
        <button type="button" onClick={() => setIsOpen(true)}>
          Huỷ suất này
        </button>
      </p>
    )
  }
  return (
    <form className="account-form cancel-session" noValidate onSubmit={submit}>
      <h2>Huỷ suất này</h2>
      <p>
        {soldSeats > 0
          ? `Đã bán ${soldSeats.toLocaleString('vi-VN')} vé, sẽ hoàn ${formatMoney(revenue)} (mô phỏng).`
          : 'Chưa bán vé nào.'}{' '}
        Ghế đang giữ cũng bị bỏ. Huỷ rồi thì không mở bán lại được.
      </p>
      <FormField id="cancel-reason" label="Lý do, khách sẽ đọc được" problem={problem}>
        <input
          id="cancel-reason"
          autoComplete="off"
          maxLength={200}
          // Form chỉ hiện ra khi vừa bấm "Huỷ suất này".
          autoFocus
          value={reason}
          aria-invalid={problem !== undefined}
          aria-describedby={problem && 'cancel-reason-problem'}
          onChange={(event) => setReason(event.target.value)}
        />
      </FormField>
      {error && <p role="alert">{error}</p>}
      <div className="form-actions">
        <button type="submit" className="primary" aria-disabled={isSending}>
          {isSending ? 'Đang huỷ…' : 'Huỷ suất và hoàn tiền'}
        </button>
        <button type="button" disabled={isSending} onClick={() => setIsOpen(false)}>
          Không huỷ
        </button>
      </div>
    </form>
  )
}
