import { useId, type WheelEvent } from 'react'
import { FormField } from '../FormField'
import { sectionName } from '../venue/seatSelection'
import { MAX_PRICE, newSpecialRows, type SectionPrices, type SpecialRows } from './priceForm'

type Props = {
  form: SectionPrices[]
  problems: ReadonlyMap<string | number, string>
  onChange: (form: SectionPrices[]) => void
}

/** Giá từng khu, và giá riêng cho vài hàng nếu cần. */
export function PriceFields({ form, problems, onChange }: Props) {
  const id = useId()
  const update = (section: SectionPrices, change: Partial<SectionPrices>) =>
    onChange(form.map((it) => (it === section ? { ...it, ...change } : it)))

  return form.map((section) => {
    const name = sectionName(section.section)
    const { rows, special } = section
    const updateRows = (target: SpecialRows, change: Partial<SpecialRows>) =>
      update(section, {
        special: special.map((it) => (it === target ? { ...it, ...change } : it)),
      })
    return (
      <div key={section.section} className="price-section" role="group" aria-label={name}>
        <PriceInput
          id={`${id}-${section.section}`}
          label={`${name} (đồng)`}
          value={section.price}
          problem={problems.get(section.section)}
          onChange={(price) => update(section, { price })}
        />
        {special.map((it) => (
          <div key={it.key} className="price-rows">
            {(['from', 'to'] as const).map((end) => (
              <div key={end} className="form-field">
                <label htmlFor={`${id}-${it.key}-${end}`}>
                  {end === 'from' ? 'Từ hàng' : 'Tới hàng'}
                </label>
                <select
                  id={`${id}-${it.key}-${end}`}
                  value={it[end]}
                  onChange={(event) => updateRows(it, { [end]: event.target.value })}
                >
                  {rows.map((row) => (
                    <option key={row}>{row}</option>
                  ))}
                </select>
              </div>
            ))}
            <PriceInput
              id={`${id}-${it.key}`}
              label="Giá riêng"
              value={it.price}
              problem={problems.get(it.key)}
              onChange={(price) => updateRows(it, { price })}
            />
            <button
              type="button"
              aria-label={`Bỏ giá riêng của hàng ${it.from} tới ${it.to}`}
              onClick={() => update(section, { special: special.filter((other) => other !== it) })}
            >
              Bỏ
            </button>
          </div>
        ))}
        {rows.length > 1 && (
          <button
            type="button"
            onClick={() => update(section, { special: [...special, newSpecialRows(rows)] })}
          >
            Thêm giá riêng cho vài hàng
          </button>
        )}
      </div>
    )
  })
}

type InputProps = {
  id: string
  label: string
  value: string
  problem: string | undefined
  onChange: (value: string) => void
}

function PriceInput({ id, label, value, problem, onChange }: InputProps) {
  return (
    <FormField id={id} label={label} problem={problem}>
      <input
        id={id}
        type="number"
        min={0}
        max={MAX_PRICE}
        step={10_000}
        value={value}
        aria-invalid={problem !== undefined}
        aria-describedby={problem && `${id}-problem`}
        // Lăn chuột để cuộn trang mà con trỏ còn trong ô thì trình duyệt đổi luôn số trong ô.
        onWheel={(event: WheelEvent<HTMLInputElement>) => event.currentTarget.blur()}
        onChange={(event) => onChange(event.target.value)}
      />
    </FormField>
  )
}
