import { getJson, post, put } from '../api'
import type { VenueLayout } from '../venue/venueLayout'

type SectionBase = {
  code: string
  seatType: 'FOLDING'
  rows: number
  /** Độ cao sàn của hàng đầu. */
  firstRowY: number
  rowDepth: number
  riserHeight: number
  seatSpacing: number
  aisleWidth: number
  rowEnds: RowEnds
}

/** Hai đầu hàng ghế có bước ra được không, trái phải tính theo người ngồi nhìn lên sân khấu. */
export type RowEnds = 'OPEN' | 'LEFT_BLOCKED' | 'RIGHT_BLOCKED' | 'BOTH_BLOCKED'

/** Khớp với `LayoutConfig.java`. Mọi kích thước tính bằng mét. */
export type Section =
  | (SectionBase & {
      shape: 'STRAIGHT'
      seatsPerRow: number
      firstRowZ: number
      centerX: number
      /** Có lối đi ngay sau các ghế số này. */
      aislesAfterSeat: number[]
    })
  | (SectionBase & {
      shape: 'ARC'
      firstRowRadius: number
      sweepDegrees: number
      blocks: number
    })

/** Phần của sân mà ban tổ chức chỉnh được. Giá tính bằng đồng, theo tên khu. */
export type SeatingPlan = { sections: Section[]; prices: Record<string, number> }

export type CurrentPlan = { code: string; name: string; revision: number; plan: SeatingPlan }

export type TakenSeat = { section: string; row: string; number: number; isSold: boolean }

export type PlanPreview = {
  /** Ghế mới, chưa lưu, mang id âm. */
  layout: VenueLayout
  held: number[]
  sold: number[]
  /** Ghế đã có người giữ hoặc mua mà sơ đồ mới bỏ mất (`lost`) hoặc dời chỗ (`moved`). */
  impact: { lost: TakenSeat[]; moved: TakenSeat[] }
}

export type EditableVenue = { code: string; name: string; seatCount: number }

const path = (code: string) => `/api/admin/venues/${encodeURIComponent(code)}/plan`

export const fetchPlan = (code: string, signal: AbortSignal) =>
  getJson<CurrentPlan>(path(code), signal)

export async function previewPlan(code: string, plan: SeatingPlan, signal: AbortSignal) {
  const response = await post(`${path(code)}/preview`, plan, signal)
  return (await response.json()) as PlanPreview
}

export async function savePlan(
  code: string,
  change: { revision: number; plan: SeatingPlan; allowsMoving: boolean },
) {
  const response = await put(path(code), change)
  return (await response.json()) as CurrentPlan
}

/**
 * Một dãy nên có nhiều nhất bao nhiêu ghế, theo số đầu ra được. Lấy từ TCVN 9369:2012 (nhà hát), Bảng
 * 6, mức khe đi 40 cm. Không tìm được quy định của Việt Nam riêng cho ghế tạm ngoài trời.
 */
const MAX_SEATS_BY_EXITS = { 0: 0, 1: 14, 2: 28 } as const

export type LongRow = { section: string; seats: number; exits: 0 | 1 | 2; limit: number }

/** Các dãy ghế liền nhau dài quá mức nên có. Mỗi khu, mỗi kiểu lối ra chỉ kể dãy dài nhất. */
export function longRows({ seats }: VenueLayout, sections: Section[]): LongRow[] {
  const rows = new Map<string, { section: string; lengths: Map<number, number> }>()
  for (const { section, row, segment } of seats) {
    const key = JSON.stringify([section, row])
    const { lengths } = rows.get(key) ?? rows.set(key, { section, lengths: new Map() }).get(key)!
    lengths.set(segment, (lengths.get(segment) ?? 0) + 1)
  }
  const endsOf = new Map(sections.map(({ code, rowEnds }) => [code, rowEnds]))
  const longest = new Map<string, LongRow>()
  for (const { section, lengths } of rows.values()) {
    const ends = endsOf.get(section) ?? 'OPEN'
    const last = Math.max(...lengths.keys())
    for (const [segment, length] of lengths) {
      // Đầu nào không phải đầu hàng thì là lối đi.
      const left = segment > 1 || ends === 'OPEN' || ends === 'RIGHT_BLOCKED'
      const right = segment < last || ends === 'OPEN' || ends === 'LEFT_BLOCKED'
      const exits = left && right ? 2 : left || right ? 1 : 0
      const limit = MAX_SEATS_BY_EXITS[exits]
      const key = JSON.stringify([section, exits])
      if (length > limit && length > (longest.get(key)?.seats ?? 0)) {
        longest.set(key, { section, seats: length, exits, limit })
      }
    }
  }
  return [...longest.values()]
}

/** "Khu A: A1, A2; Khu B: C5". Dài quá thì chỉ kể vài ghế đầu. */
export function listSeats(seats: TakenSeat[], limit = 12): string {
  const bySection = new Map<string, string[]>()
  for (const { section, row, number } of seats.slice(0, limit)) {
    bySection.set(section, [...(bySection.get(section) ?? []), `${row}${number}`])
  }
  const text = [...bySection].map(([section, names]) => `${section}: ${names.join(', ')}`)
  return text.join('; ') + (seats.length > limit ? ` và ${seats.length - limit} ghế khác` : '')
}
