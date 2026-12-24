import { useEffect, useRef } from 'react'
import { formatMoney, formatShortDay } from '../format'
import { TYPE_NAMES } from './events'
import { MAX_PRICES, NEAR_DAYS, type EventFilter } from './eventFilter'

type Props = {
  filter: EventFilter
  /** Những ngày có suất, dạng "2026-12-26". */
  days: string[]
  onChange: (name: keyof EventFilter, value: string) => void
}

export function EventFilterBar({ filter, days, onChange }: Props) {
  const { q, type, date, maxPrice } = filter
  const searchRef = useRef<HTMLInputElement>(null)

  // Ô tìm tự giữ chữ đang gõ. Để React ghi lại từ địa chỉ trang thì bộ gõ tiếng Việt dễ mất dấu. Chỉ
  // chép lại khi chữ đổi từ ngoài ô: bấm Bỏ lọc, bấm link về trang chủ, hay bấm lùi.
  useEffect(() => {
    const search = searchRef.current!
    if (document.activeElement !== search) search.value = q
  }, [q])

  // Mở link cũ, ngày trong đó đã hết suất: vẫn phải ghi đúng ngày đang lọc.
  const isOtherDay = date !== null && !Object.hasOwn(NEAR_DAYS, date) && !days.includes(date)
  const listedDays = isOtherDay ? [...days, date].sort() : days
  return (
    <form
      className="event-filter"
      role="search"
      aria-label="Tìm và lọc sự kiện"
      onSubmit={(event) => {
        event.preventDefault()
        // Gõ tới đâu lọc tới đó rồi, nên bấm Tìm trên điện thoại chỉ cần cất bàn phím.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      }}
    >
      <input
        ref={searchRef}
        type="search"
        name="q"
        aria-label="Tên sự kiện"
        placeholder="Tìm tên sự kiện"
        autoComplete="off"
        enterKeyHint="search"
        maxLength={100}
        defaultValue={q}
        onChange={(event) => onChange('q', event.target.value)}
      />
      <select
        aria-label="Loại"
        value={type ?? ''}
        onChange={(event) => onChange('type', event.target.value)}
      >
        <option value="">Mọi loại</option>
        {Object.entries(TYPE_NAMES).map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
      <select
        aria-label="Ngày"
        value={date ?? ''}
        onChange={(event) => onChange('date', event.target.value)}
      >
        <option value="">Mọi ngày</option>
        {Object.entries(NEAR_DAYS).map(([value, name]) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
        {listedDays.map((day) => (
          <option key={day} value={day}>
            {formatShortDay(`${day}T00:00:00+07:00`)}
          </option>
        ))}
      </select>
      <select
        aria-label="Giá vé"
        value={maxPrice ?? ''}
        onChange={(event) => onChange('maxPrice', event.target.value)}
      >
        <option value="">Mọi giá</option>
        {MAX_PRICES.map((price) => (
          <option key={price} value={price}>
            Tới {formatMoney(price)}
          </option>
        ))}
      </select>
    </form>
  )
}
