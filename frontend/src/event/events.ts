import { getJson } from '../api'
import { formatDay } from '../format'
import type { VenueLayout } from '../venue/venueLayout'
import { fetchAvailability, type Availability } from './holds'
import { mustQueue } from './queue'

/** Mọi giá tính bằng đồng, mọi thời điểm là chuỗi ISO theo giờ UTC. */
type EventInfo = {
  id: number
  title: string
  type: 'MOVIE' | 'CONCERT'
  description: string
  durationMinutes: number
}

/** Chỉ gồm các suất sắp diễn, suất gần nhất lên trước. */
export type EventSummary = EventInfo & {
  sessions: Pick<SessionSummary, 'startsAt' | 'minPrice' | 'opensAt'>[]
}

export type SessionSummary = {
  id: number
  startsAt: string
  venueName: string
  minPrice: number
  maxPrice: number
  availableSeats: number
  /** Giờ mở bán. `null` là đang bán. */
  opensAt: string | null
}

/** Chỉ gồm các suất sắp diễn, có thể chưa mở bán. */
export type EventDetail = EventInfo & { sessions: SessionSummary[] }

export type SessionDetail = {
  id: number
  eventId: number
  title: string
  type: EventInfo['type']
  venueName: string
  startsAt: string
  /** Giữ ghế được ngay lúc này. */
  onSale: boolean
  /** Giờ mở bán. `null` là đang bán hoặc đã ngừng bán. */
  opensAt: string | null
  /** Vì sao ban tổ chức huỷ suất này. `null` nếu không bị huỷ. */
  cancelReason: string | null
  /** Tăng mỗi lần quản trị sửa hoặc huỷ suất này. */
  revision: number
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

const sessionPath = (id: string) => `/api/sessions/${encodeURIComponent(id)}`

/**
 * Hỏi giá sau khi đã có sơ đồ và suất, nên giá không bao giờ cũ hơn `revision` của chúng. Hỏi cùng
 * lúc mà trúng lúc ban tổ chức lưu thì có thể nhận sơ đồ mới kèm giá cũ, và không có gì báo là phải
 * tải lại.
 */
async function fetchLayoutThenPrices(
  path: string,
  session: Promise<SessionDetail>,
  signal: AbortSignal,
) {
  const [layout] = await Promise.all([getJson<VenueLayout>(`${path}/layout`, signal), session])
  const prices = await getJson<{ seatId: number; price: number }[]>(`${path}/prices`, signal)
  return [layout, prices] as const
}

export async function fetchSession(id: string, signal: AbortSignal): Promise<SessionData> {
  const path = sessionPath(id)
  // Phải xếp hàng thì thôi tải sơ đồ, để người đang chờ không làm nặng thêm máy chủ.
  const failure = new AbortController()
  const layoutSignal = AbortSignal.any([signal, failure.signal])
  const asked = getJson<SessionDetail>(path, signal)
  const [session, [layout, prices], availability] = await Promise.all([
    asked,
    fetchLayoutThenPrices(path, asked, layoutSignal),
    fetchAvailability(id, signal),
  ]).catch((error: unknown) => {
    failure.abort()
    throw error
  })
  return {
    session,
    layout,
    prices: new Map(prices.map(({ seatId, price }) => [seatId, price])),
    availability,
  }
}

/**
 * Mở trang chọn ghế.
 *
 * @returns `data` là `null` nếu suất có hàng chờ và chưa tới lượt
 */
export async function visitSession(
  id: string,
  signal: AbortSignal,
): Promise<{ session: SessionDetail; data: SessionData | null }> {
  try {
    const data = await fetchSession(id, signal)
    return { session: data.session, data }
  } catch (error) {
    if (!mustQueue(error)) throw error
    return { session: await getJson<SessionDetail>(sessionPath(id), signal), data: null }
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
