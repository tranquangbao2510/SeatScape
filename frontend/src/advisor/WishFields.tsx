import { useId, type ReactNode } from 'react'
import type { DistancePreference, Priority } from './advisor'
import type { DraftProblems, WishDraft } from './wishForm'

const DISTANCES: { value: DistancePreference; label: string }[] = [
  { value: 'ANY', label: 'Sao cũng được' },
  { value: 'NEAR', label: 'Gần' },
  { value: 'MEDIUM', label: 'Vừa' },
  { value: 'FAR', label: 'Xa' },
]

const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'CENTER', label: 'Ngồi chính giữa' },
  { value: 'CLEAR_VIEW', label: 'Ít bị che' },
  { value: 'EASY_ON_NECK', label: 'Khỏi ngước cổ' },
]

const BUDGET_SCOPES = [
  { value: 'TOTAL', label: 'Cả nhóm' },
  { value: 'PER_TICKET', label: 'Mỗi vé' },
] as const

type Props = {
  draft: WishDraft
  /** Những chỗ cần hỏi lại, chỉ hiện sau khi đã bấm tìm. */
  problems: DraftProblems | null
  onChange: (change: Partial<WishDraft>) => void
}

/** Bộ lọc thủ công. AI đọc câu nói xong cũng chỉ điền vào đây. */
export function WishFields({ draft, problems, onChange }: Props) {
  const id = useId()
  const isAlone = Number(draft.partySize) === 1
  return (
    <>
      <div className="wish-row">
        <div className="wish-field">
          <label htmlFor={`${id}-size`}>Số người</label>
          <input
            id={`${id}-size`}
            inputMode="numeric"
            autoComplete="off"
            value={draft.partySize}
            aria-invalid={problems?.partySize !== undefined}
            aria-describedby={problems?.partySize && `${id}-size-problem`}
            onChange={(event) => onChange({ partySize: event.target.value })}
          />
        </div>
        <div className="wish-field wish-budget">
          <label htmlFor={`${id}-budget`}>Ngân sách (đồng, bỏ trống là không giới hạn)</label>
          <input
            id={`${id}-budget`}
            inputMode="numeric"
            autoComplete="off"
            placeholder="Ví dụ 500.000"
            value={draft.budget}
            aria-invalid={problems?.budget !== undefined}
            aria-describedby={problems?.budget && `${id}-budget-problem`}
            onChange={(event) => onChange({ budget: event.target.value })}
          />
        </div>
      </div>
      <Problem id={`${id}-size-problem`} text={problems?.partySize} />
      <Problem id={`${id}-budget-problem`} text={problems?.budget} />

      {draft.budget.trim() !== '' && !isAlone && (
        <Choices legend="Ngân sách này là cho">
          {BUDGET_SCOPES.map(({ value, label }) => (
            <label key={value}>
              <input
                type="radio"
                name={`${id}-scope`}
                checked={draft.budgetScope === value}
                aria-describedby={problems?.budgetScope && `${id}-scope-problem`}
                onChange={() => onChange({ budgetScope: value })}
              />
              {label}
            </label>
          ))}
        </Choices>
      )}
      <Problem id={`${id}-scope-problem`} text={problems?.budgetScope} />

      <Choices legend="Khoảng cách tới màn hình hay sân khấu">
        {DISTANCES.map(({ value, label }) => (
          <label key={value}>
            <input
              type="radio"
              name={`${id}-distance`}
              checked={draft.distancePreference === value}
              onChange={() => onChange({ distancePreference: value })}
            />
            {label}
          </label>
        ))}
      </Choices>

      <Choices legend="Ưu tiên">
        {PRIORITIES.map(({ value, label }) => (
          <label key={value}>
            <input
              type="checkbox"
              checked={draft.priorities.includes(value)}
              onChange={(event) =>
                onChange({
                  priorities: event.target.checked
                    ? [...draft.priorities, value]
                    : draft.priorities.filter((priority) => priority !== value),
                })
              }
            />
            {label}
          </label>
        ))}
      </Choices>

      {!isAlone && (
        <label className="wish-together">
          <input
            type="checkbox"
            checked={draft.mustSitTogether}
            onChange={(event) => onChange({ mustSitTogether: event.target.checked })}
          />
          Phải ngồi liền nhau
        </label>
      )}
    </>
  )
}

function Choices({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="wish-choices">
      <legend>{legend}</legend>
      {children}
    </fieldset>
  )
}

const Problem = ({ id, text }: { id: string; text: string | undefined }) => (
  <p id={id} className="wish-problem">
    {text}
  </p>
)
