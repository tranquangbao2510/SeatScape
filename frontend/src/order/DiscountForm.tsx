import { useId, useState, type SubmitEvent } from 'react'
import { explainDiscount, tryDiscount, type Offer } from './discounts'

type Props = {
  sessionId: number
  /** Chữ trong ô nhập. */
  typed: string
  onType: (typed: string) => void
  /** Mã đang được dùng, `null` là chưa có. */
  offer: Offer | null
  onChange: (offer: Offer | null) => void
  /** Lỗi không phải do mã: hết phiên, mất ghế, mất mạng. Trả về câu cần hiện ở đây, nếu có. */
  onOtherError: (error: unknown) => string | null
  isLocked: boolean
}

/** Nhập mã giảm giá. Ô và nút luôn nằm yên một chỗ, nên dùng bàn phím không bị mất con trỏ. */
export function DiscountForm(props: Props) {
  const { sessionId, typed, onType, offer, onChange, onOtherError, isLocked } = props
  const id = useId()
  const [problem, setProblem] = useState<string | null>(null)
  const [isTrying, setIsTrying] = useState(false)

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (isTrying || isLocked) return
    setProblem(null)
    if (offer) {
      onType('')
      onChange(null)
      return
    }
    if (!typed.trim()) {
      setProblem('Nhập mã giảm giá trước đã.')
      return
    }
    setIsTrying(true)
    try {
      const next = await tryDiscount(sessionId, typed)
      onType(next.code)
      onChange(next)
    } catch (error) {
      setProblem(explainDiscount(error) ?? onOtherError(error))
    } finally {
      setIsTrying(false)
    }
  }

  return (
    <form className="discount-form" onSubmit={submit}>
      <label htmlFor={id}>Mã giảm giá</label>
      <div>
        <input
          id={id}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={100}
          value={typed}
          readOnly={offer !== null || isTrying || isLocked}
          aria-invalid={problem !== null}
          aria-describedby={`${id}-problem`}
          onChange={(event) => {
            setProblem(null)
            onType(event.target.value)
          }}
        />
        <button type="submit" aria-disabled={isTrying || isLocked}>
          {offer ? 'Bỏ mã' : 'Áp dụng'}
        </button>
      </div>
      <p id={`${id}-problem`} role="alert">
        {problem}
      </p>
    </form>
  )
}
