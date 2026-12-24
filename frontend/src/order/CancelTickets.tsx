import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { useAccount } from '../account/account'
import { ApiError } from '../api'
import { formatMoney, formatWhen } from '../format'
import { seatCode } from '../venue/seatSelection'
import { cancelTickets, fetchOrder, type OrderWithTickets } from './orders'

type Props = {
  data: OrderWithTickets
  /** Đơn sau khi huỷ. */
  onChange: (data: OrderWithTickets) => void
}

/** Tự huỷ vài vé chưa dùng của một đơn, rồi được hoàn tiền mô phỏng. */
export function CancelTickets({ data, onChange }: Props) {
  const { order, tickets, cancelBy, canCancel } = data
  const { setAccount } = useAccount()
  const [openedAt] = useState(() => Date.now())
  const [isOpen, setIsOpen] = useState(false)
  const [pickedIds, setPickedIds] = useState<readonly number[]>([])
  const [isSending, setIsSending] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const doneRef = useRef<HTMLParagraphElement>(null)

  // Nút vừa bấm đã biến mất, nên đưa người dùng bàn phím và trình đọc màn hình tới đây.
  useEffect(() => {
    if (done !== null) doneRef.current?.focus()
  }, [done])

  const unused = tickets.filter(({ usedAt }) => usedAt === null)
  // Chỉ có một vé thì không bắt chọn.
  const picked = unused.length === 1 ? unused : unused.filter(({ id }) => pickedIds.includes(id))
  const refund = picked.reduce((sum, { price, discount }) => sum + price - discount, 0)

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (isSending) return
    if (picked.length === 0) {
      setProblem('Chọn vé muốn huỷ đã.')
      return
    }
    setProblem(null)
    setIsSending(true)
    try {
      const next = await cancelTickets(
        order.id,
        picked.map(({ id }) => id),
      )
      onChange(next)
      setIsOpen(false)
      setPickedIds([])
      const seats = picked.map(({ seat }) => seatCode(seat)).join(', ')
      setDone(`Đã huỷ vé ghế ${seats}, hoàn ${formatMoney(refund)} (mô phỏng).`)
    } catch (error) {
      const status = error instanceof ApiError ? error.status : null
      if (status === 401) {
        // RequireAccount tự đưa tới trang đăng nhập rồi quay lại đây.
        setAccount(null)
      } else if (status === 409) {
        const { reason } = ((error as ApiError).body ?? {}) as { reason?: string }
        setProblem(
          reason === 'USED'
            ? 'Có vé vừa được quét ở cửa nên không huỷ được nữa. Chưa vé nào bị huỷ.'
            : 'Không kịp huỷ, chưa vé nào bị huỷ.',
        )
        await fetchOrder(String(order.id), new AbortController().signal).then(onChange, () => {})
      } else {
        setProblem('Chưa biết đã huỷ được chưa. Cứ bấm lại, không bị huỷ hay hoàn tiền hai lần.')
      }
    } finally {
      setIsSending(false)
    }
  }

  const hasStarted = Date.parse(order.startsAt) <= openedAt
  return (
    <section className="cancel-tickets screen-only">
      {done && (
        <p ref={doneRef} role="status" tabIndex={-1}>
          {done}
        </p>
      )}
      {problem && <p role="alert">{problem}</p>}
      {unused.length > 0 && !canCancel && !hasStarted && (
        <p>Đã quá hạn tự huỷ vé, hạn là {formatWhen(cancelBy)}.</p>
      )}
      {unused.length > 0 && canCancel && !isOpen && (
        <div className="form-actions">
          <button
            type="button"
            onClick={() => {
              setDone(null)
              setIsOpen(true)
            }}
          >
            Huỷ vé
          </button>
          <p>Tự huỷ được tới {formatWhen(cancelBy)}.</p>
        </div>
      )}
      {unused.length > 0 && canCancel && isOpen && (
        <form onSubmit={submit}>
          {unused.length > 1 && (
            <fieldset>
              <legend>Huỷ vé nào?</legend>
              {unused.map(({ id, seat, price, discount }) => (
                <label key={id} className="check-row">
                  <input
                    type="checkbox"
                    checked={pickedIds.includes(id)}
                    disabled={isSending}
                    onChange={(event) => {
                      setProblem(null)
                      setPickedIds(
                        event.target.checked
                          ? [...pickedIds, id]
                          : pickedIds.filter((it) => it !== id),
                      )
                    }}
                  />
                  Ghế {seatCode(seat)}, {formatMoney(price - discount)}
                </label>
              ))}
            </fieldset>
          )}
          <p>
            Ghế huỷ được bán lại ngay cho người khác. Tiền hoàn là mô phỏng, đúng bằng số đã trả cho
            vé đó.
          </p>
          <div className="form-actions">
            <button type="submit" className="primary" aria-disabled={isSending}>
              {isSending
                ? 'Đang huỷ…'
                : picked.length === 0
                  ? 'Huỷ vé'
                  : `Huỷ ${picked.length} vé, hoàn ${formatMoney(refund)}`}
            </button>
            <button
              type="button"
              disabled={isSending}
              onClick={() => {
                setProblem(null)
                setPickedIds([])
                setIsOpen(false)
              }}
            >
              Không huỷ
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
