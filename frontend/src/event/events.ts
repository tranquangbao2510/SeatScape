import { getJson } from '../api'
import { formatDay } from '../format'
import type { VenueLayout } from '../venue/venueLayout'
import { fetchAvailability, type Availability } from './holds'

/** Mọi giá tính bằng đồng, mọi thời điểm là chuỗi ISO theo giờ UTC. */
type EventInfo = {
  id: number
  title: string
  type: 'MOVIE' | 'CONCERT'
  description: string
  durationMinutes: number
}

export type EventSummary = EventInfo & {
  nextStartsAt: string
  sessionCount: number
  minPrice: number
}

export type SessionSummary = {
  id: number
  startsAt: string
  venueName: string
  minPrice: number
  maxPrice: number
  availableSeats: number
}

/** Chỉ gồm các suất còn mở bán. */
export type EventDetail = EventInfo & { sessions: SessionSummary[] }

export type SessionDetail = {
  id: number
  eventId: number
  title: string
  type: EventInfo['type']
  venueName: string
  startsAt: string
  /** `false` khi suất đã bắt đầu hoặc bị huỷ. */
  onSale: boolean
}

export const TYPE_NAMES = { MOVIE: 'Phim', CONCERT: 'Concert' } as const

export const fetchEvents = (_: null, signal: AbortSignal) =>
  getJson<EventSummary[]>('/api/events', signal)

export const fetchEvent = (id: string, signal: AbortSignal) =>
  getJson<EventDetail>(`/api/events/${encodeURIComponent(id)}`, signal)

export type SessionData = {
  session: SessionDetail
  layout: VenueLayout
  /** Giá của từng ghế, theo id. */
  prices: ReadonlyMap<number, number>
  availability: Availability
}

/**
 * Hỏi giá sau khi đã có sơ đồ, nên giá không bao giờ cũ hơn `layout.revision`. Hỏi cùng lúc mà trúng
 * lúc ban tổ chức lưu thì có thể nhận sơ đồ mới kèm giá cũ, và không có gì báo là phải tải lại.
 */
async function fetchLayoutThenPrices(path: string, signal: AbortSignal) {
  const layout = await getJson<VenueLayout>(`${path}/layout`, signal)
  const prices = await getJson<{ seatId: number; price: number }[]>(`${path}/prices`, signal)
  return [layout, prices] as const
}

export async function fetchSession(id: string, signal: AbortSignal): Promise<SessionData> {
  const path = `/api/sessions/${encodeURIComponent(id)}`
  const [session, [layout, prices], availability] = await Promise.all([
    getJson<SessionDetail>(path, signal),
    fetchLayoutThenPrices(path, signal),
    fetchAvailability(id, signal),
  ])
  return {
    session,
    layout,
    prices: new Map(prices.map(({ seatId, price }) => [seatId, price])),
    availability,
  }
}

/** Nhóm các suất theo ngày ở Việt Nam. Suất đã theo thứ tự thời gian thì các ngày cũng vậy. */
export function groupByDay<S extends { startsAt: string }>(sessions: S[]): [string, S[]][] {
  const days = new Map<string, S[]>()
  for (const session of sessions) {
    const day = formatDay(session.startsAt)
    days.set(day, [...(days.get(day) ?? []), session])
  }
  return [...days]
}
