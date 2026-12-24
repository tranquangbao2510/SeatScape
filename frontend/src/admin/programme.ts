import { ApiError, del, getJson, post, put } from '../api'
import type { TYPE_NAMES } from '../event/events'

/** Giá chung của một khu, hoặc giá riêng của vài hàng nếu `rows` không rỗng. Tính bằng đồng. */
export type Price = { section: string; rows: string[]; price: number }

export type EventInfo = {
  title: string
  type: keyof typeof TYPE_NAMES
  description: string
  durationMinutes: number
}

export type EventRow = Pick<EventInfo, 'title' | 'type'> & {
  id: number
  upcomingSessions: number
  /** `null` nếu không còn suất nào sắp diễn. */
  nextStartsAt: string | null
}

export type ManagedSession = {
  id: number
  venueCode: string
  venueName: string
  startsAt: string
  /** Giờ mở bán đã hẹn, kể cả khi đã qua. `null` là bán ngay từ đầu. */
  saleOpensAt: string | null
  /** Đã tới giờ mở bán. */
  isOpen: boolean
  prices: Price[]
  /** Giá đi theo sơ đồ sân, đổi sơ đồ là đổi theo. */
  followsPlan: boolean
  /** Đã có người giữ ghế hoặc đặt vé, nên chỉ còn đổi được giá. */
  hasBuyers: boolean
  soldSeats: number
  /** Tiền của các vé đã bán, cũng là số phải hoàn nếu huỷ suất. */
  revenue: number
}

/** `sessions` chỉ gồm các suất sắp diễn. */
export type ManagedEvent = EventInfo & { id: number; sessions: ManagedSession[] }

export type Room = {
  code: string
  name: string
  seatCount: number
  /** Hàng gần sân khấu đứng trước. */
  sections: { code: string; rows: string[] }[]
  /** Giá trong sơ đồ, rỗng nếu không phải sân tự chỉnh. */
  planPrices: Price[]
}

/** `prices` là `null` thì theo giá trong sơ đồ sân. Giờ là giờ Việt Nam, ví dụ "2027-01-02T19:30", `saleOpensAt` là `null` thì bán ngay. */
type SessionInfo = {
  venueCode: string
  startsAt: string
  saleOpensAt: string | null
  prices: Price[] | null
}
type NewSessions = Omit<SessionInfo, 'startsAt'> & { startsAt: string[] }

const EVENTS = '/api/admin/events'
const eventPath = (id: number | string) => `${EVENTS}/${encodeURIComponent(id)}`
const sessionPath = (id: number) => `/api/admin/sessions/${id}`

export const fetchEventRows = (_: null, signal: AbortSignal) => getJson<EventRow[]>(EVENTS, signal)

export const fetchManagedEvent = (id: string, signal: AbortSignal) =>
  getJson<ManagedEvent>(eventPath(id), signal)

export const fetchRooms = (signal: AbortSignal) => getJson<Room[]>('/api/admin/rooms', signal)

export const createEvent = async (info: EventInfo) =>
  (await (await post(EVENTS, info)).json()) as ManagedEvent

export const saveEvent = async (id: number, info: EventInfo) =>
  (await (await put(eventPath(id), info)).json()) as ManagedEvent

export const addSessions = (eventId: number, sessions: NewSessions) =>
  post(`${eventPath(eventId)}/sessions`, sessions)

export const saveSession = (id: number, session: SessionInfo) => put(sessionPath(id), session)

export const deleteSession = (id: number) => del(sessionPath(id))

export type SessionRefund = { orders: number; tickets: number; refunded: number }

/** Huỷ suất, bỏ mọi lượt giữ ghế và hoàn tiền mọi vé. Không mở lại được. */
export const cancelSession = async (id: number, reason: string) =>
  (await (await post(`${sessionPath(id)}/cancellation`, { reason })).json()) as SessionRefund

/** Backend từ chối vì đụng với các suất đang có thì có sẵn câu giải thích. */
export function explain(error: unknown): string {
  const status = error instanceof ApiError ? error.status : null
  if (status === 409) {
    const { detail } = ((error as ApiError).body ?? {}) as { detail?: string }
    return detail ?? 'Không lưu được. Hãy tải lại trang rồi thử lại.'
  }
  if (status === 400) return 'Có chỗ chưa đúng. Hãy kiểm tra lại các ô.'
  if (status === 404) return 'Không còn sự kiện hoặc suất này. Có thể vừa bị xoá ở nơi khác.'
  return 'Không gọi được máy chủ. Hãy thử lại.'
}
