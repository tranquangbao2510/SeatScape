import { getJson } from '../api'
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

export async function fetchSession(id: string, signal: AbortSignal): Promise<SessionData> {
  const path = `/api/sessions/${encodeURIComponent(id)}`
  const [session, layout, prices, availability] = await Promise.all([
    getJson<SessionDetail>(path, signal),
    getJson<VenueLayout>(`${path}/layout`, signal),
    getJson<{ seatId: number; price: number }[]>(`${path}/prices`, signal),
    fetchAvailability(id, signal),
  ])
  return {
    session,
    layout,
    prices: new Map(prices.map(({ seatId, price }) => [seatId, price])),
    availability,
  }
}
