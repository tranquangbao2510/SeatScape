import type { Price, Room } from './programme'

/** Giá riêng cho các hàng liền nhau, từ `from` tới `to`. */
export type SpecialRows = { key: number; from: string; to: string; price: string }

/** Các ô giá của một khu, giữ nguyên chữ đang gõ. */
export type SectionPrices = {
  section: string
  rows: string[]
  price: string
  special: SpecialRows[]
}

/** Khớp với `SeatingPlan.MAX_PRICE`. */
export const MAX_PRICE = 100_000_000

let lastKey = 0
export const newSpecialRows = (rows: string[]): SpecialRows => ({
  key: ++lastKey,
  from: rows[0]!,
  to: rows[0]!,
  price: '',
})

/** Đổi bảng giá thành các ô để sửa. Các hàng cùng giá mà không liền nhau thì thành nhiều dòng. */
export function toForm(sections: Room['sections'], prices: Price[]): SectionPrices[] {
  return sections.map(({ code, rows }) => {
    const ofSection = prices.filter(({ section }) => section === code)
    const special: SpecialRows[] = []
    let last: SpecialRows | null = null
    for (const row of rows) {
      const own = ofSection.find((price) => price.rows.includes(row))
      if (!own) last = null
      else if (last?.price === String(own.price)) last.to = row
      else {
        last = { key: ++lastKey, from: row, to: row, price: String(own.price) }
        special.push(last)
      }
    }
    const common = ofSection.find((price) => price.rows.length === 0)
    return { section: code, rows, price: common ? String(common.price) : '', special }
  })
}

function rowsBetween({ rows }: SectionPrices, { from, to }: SpecialRows): string[] {
  const [a, b] = [rows.indexOf(from), rows.indexOf(to)]
  return rows.slice(Math.min(a, b), Math.max(a, b) + 1)
}

export const fromForm = (form: SectionPrices[]): Price[] =>
  form.flatMap((section) => [
    { section: section.section, rows: [], price: Number(section.price) },
    ...section.special.map((special) => ({
      section: section.section,
      rows: rowsBetween(section, special),
      price: Number(special.price),
    })),
  ])

function checkPrice(text: string): string | undefined {
  if (!text.trim()) return 'Nhập giá vé.'
  const price = Number(text)
  if (!Number.isInteger(price) || price < 0) return 'Giá phải là số nguyên, từ 0 đồng.'
  if (price > MAX_PRICE) return 'Giá cao nhất là 100 triệu đồng.'
}

/** Lời nhắc theo tên khu, hoặc theo `key` của dòng giá riêng. Rỗng là đúng hết. */
export function checkPrices(form: SectionPrices[]): Map<string | number, string> {
  const problems = new Map<string | number, string>()
  for (const section of form) {
    const problem = checkPrice(section.price)
    if (problem) problems.set(section.section, problem)
    const seen = new Set<string>()
    for (const special of section.special) {
      const rows = rowsBetween(section, special)
      const twice = rows.find((row) => seen.has(row))
      rows.forEach((row) => seen.add(row))
      const specialProblem = twice ? `Hàng ${twice} có hai giá riêng.` : checkPrice(special.price)
      if (specialProblem) problems.set(special.key, specialProblem)
    }
  }
  return problems
}
