import type { ReactNode } from 'react'

type Props = {
  /** `id` của ô nhập. Lời nhắc có `id` là `<id>-problem`, để ô nhập trỏ tới. */
  id: string
  label: string
  problem: string | undefined
  children: ReactNode
}

/** Một ô nhập kèm tên ở trên và lời nhắc ở dưới. */
export function FormField({ id, label, problem, children }: Props) {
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
