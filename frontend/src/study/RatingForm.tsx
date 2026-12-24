import { useState } from 'react'

type Rating = { ease: number; confidence: number | null }

type Props = {
  /** Việc chọn theo ý thích thì hỏi thêm có chắc không. */
  asksConfidence: boolean
  onSubmit: (rating: Rating) => void
  onStop: () => void
}

export function RatingForm({ asksConfidence, onSubmit, onStop }: Props) {
  const [ease, setEase] = useState<number | null>(null)
  const [confidence, setConfidence] = useState<number | null>(null)
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit({ ease: ease!, confidence })
      }}
    >
      <Scale
        name="ease"
        question="Việc vừa rồi khó hay dễ?"
        low="Rất khó"
        high="Rất dễ"
        value={ease}
        onChange={setEase}
      />
      {asksConfidence && (
        <Scale
          name="confidence"
          question="Bạn chắc tới đâu là hai ghế này đúng ý mình?"
          low="Không chắc"
          high="Rất chắc"
          value={confidence}
          onChange={setConfidence}
        />
      )}
      <div className="study-actions">
        <button type="submit" className="primary">
          Tiếp tục
        </button>
        <button type="button" onClick={onStop}>
          Dừng thử
        </button>
      </div>
    </form>
  )
}

type ScaleProps = {
  name: string
  question: string
  low: string
  high: string
  value: number | null
  onChange: (value: number) => void
}

function Scale({ name, question, low, high, value, onChange }: ScaleProps) {
  return (
    <fieldset className="study-scale">
      <legend>{question}</legend>
      <span>{low}</span>
      {[1, 2, 3, 4, 5, 6, 7].map((point) => (
        <label key={point}>
          {/* Chưa chọn thì trình duyệt tự nhắc, không gửi được. */}
          <input
            type="radio"
            name={name}
            required
            checked={value === point}
            onChange={() => onChange(point)}
          />
          {point}
        </label>
      ))}
      <span>{high}</span>
    </fieldset>
  )
}
