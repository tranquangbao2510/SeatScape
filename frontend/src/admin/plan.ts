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
}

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
 * Từ mức này trở lên thì nhắc nên thêm lối đi. Theo hướng dẫn sự kiện cộng đồng của City of Wanneroo
 * (Úc): giữa hai lối đi không quá 17 ghế. Chưa đối chiếu với quy định của Việt Nam.
 */
const MAX_SEATS_BETWEEN_AISLES = 17

/** Các dãy ghế liền nhau dài quá mức nên có, mỗi khu một dòng. */
export function longRows({ seats }: VenueLayout): { section: string; seats: number }[] {
  const lengths = new Map<string, number>()
  for (const { section, row, segment } of seats) {
    const key = JSON.stringify([section, row, segment])
    lengths.set(key, (lengths.get(key) ?? 0) + 1)
  }
  const longest = new Map<string, number>()
  for (const [key, length] of lengths) {
    const [section] = JSON.parse(key) as [string]
    longest.set(section, Math.max(longest.get(section) ?? 0, length))
  }
  return [...longest]
    .filter(([, length]) => length > MAX_SEATS_BETWEEN_AISLES)
    .map(([section, length]) => ({ section, seats: length }))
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
