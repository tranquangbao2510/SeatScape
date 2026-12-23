import { formatPriceRange } from '../format'
import type { VenueLayout } from './venueLayout'

/** Màu theo giá, từ đắt xuống rẻ. Màu đậm nhạt khác nhau, chữ đen trong ghế đọc được trên mọi màu. */
const COLORS = ['#ffd166', '#ff8a5c', '#d98cff', '#6fa8ff', '#e8e6f0', '#9a9db8'] as const

export type PriceTier = {
  color: string
  /** Ví dụ "1.800.000 ₫". Phòng có quá nhiều mức giá thì mức cuối gộp mấy giá rẻ nhất. */
  text: string
  /** Ví dụ "Sàn A đến E" hoặc "Tầng 1". */
  places: string
}

export type SeatPrices = {
  tiers: PriceTier[]
  colorOf: (seatId: number) => string | undefined
}

/** Khu nào, hàng nào giá bao nhiêu. */
export function seatPrices(
  { seats, tiers: rows, sections }: VenueLayout,
  prices: ReadonlyMap<number, number>,
): SeatPrices {
  const levels = [...new Set(prices.values())].sort((a, b) => b - a)
  const levelOf = (price: number) => Math.min(levels.indexOf(price), COLORS.length - 1)
  const colors = new Map<number, string>()
  /** Mỗi mức giá có những hàng nào, viết thành "khu/hàng". */
  const rowsAt = COLORS.map(() => new Set<string>())
  for (const { id, section, row } of seats) {
    const price = prices.get(id)
    if (price === undefined) continue
    const level = levelOf(price)
    colors.set(id, COLORS[level]!)
    rowsAt[level]!.add(`${section}/${row}`)
  }

  const placesOf = (level: number) =>
    sections
      .flatMap(({ code }) => {
        const own = rows.filter(({ section }) => section === code).map(({ row }) => row)
        const here = own.map((row) => rowsAt[level]!.has(`${code}/${row}`))
        if (!here.includes(true)) return []
        const isWhole = !here.includes(false)
        // Phòng chỉ có một khu thì khu đó không có tên.
        const name = sections.length === 1 ? '' : code
        if (isWhole) return [name || 'Mọi hàng']
        return [`${name || 'Hàng'} ${runs(own, here)}`]
      })
      .join('; ')

  return {
    tiers: COLORS.slice(0, levels.length).map((color, level) => {
      const own = levels.filter((price) => levelOf(price) === level)
      return { color, text: formatPriceRange(own.at(-1)!, own[0]!), places: placesOf(level) }
    }),
    colorOf: (seatId) => colors.get(seatId),
  }
}

/** Các hàng liền nhau thì gộp lại, ví dụ "A đến D, I, J". */
function runs(rows: string[], isIn: boolean[]): string {
  const parts: string[] = []
  for (let from = 0; from < rows.length; from++) {
    if (!isIn[from]) continue
    let to = from
    while (isIn[to + 1]) to++
    if (to - from >= 2) parts.push(`${rows[from]} đến ${rows[to]}`)
    else parts.push(...rows.slice(from, to + 1))
    from = to
  }
  return parts.join(', ')
}
