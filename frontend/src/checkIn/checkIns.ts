import { getJson, post } from '../api'
import type { SessionDetail } from '../event/events'
import type { OrderedSeat } from '../order/orders'

/** `ADMITTED` là cho vào, và vé vừa được ghi là đã dùng. Mọi kết quả khác là không cho vào. */
export type CheckInResult = 'ADMITTED' | 'ALREADY_USED' | 'WRONG_SESSION' | 'CANCELLED' | 'UNKNOWN'

export type ScannedTicket = {
  id: number
  sessionId: number
  title: string
  venueName: string
  startsAt: string
  seat: OrderedSeat
  /** `null` nếu vé chưa dùng, ví dụ vé của suất khác. */
  usedAt: string | null
}

export type Attendance = {
  /** Số vé đã bán của suất. */
  tickets: number
  admitted: number
}

export type CheckIn = {
  result: CheckInResult
  /** `null` nếu không có vé nào mang mã này. */
  ticket: ScannedTicket | null
  attendance: Attendance
}

export type SessionAtDoor = {
  id: number
  title: string
  venueName: string
  startsAt: string
  status: 'ON_SALE' | 'CANCELLED'
  soldSeats: number
}

const HOUR_MS = 3_600_000

/** Suất bắt đầu hơn chừng này trước đây thì chắc đã xong. */
const LONGEST_SHOW_MS = 12 * HOUR_MS

/** Còn lâu hơn chừng này mới diễn thì dễ là đang quét thử. */
const EARLY_MS = 12 * HOUR_MS

/** Các suất còn người vào, suất gần nhất lên trước. */
export async function fetchSessionsAtDoor(_: null, signal: AbortSignal) {
  const sessions = await getJson<SessionAtDoor[]>('/api/admin/sessions', signal)
  const earliest = Date.now() - LONGEST_SHOW_MS
  return sessions.filter(
    ({ startsAt, status }) => status !== 'CANCELLED' && Date.parse(startsAt) > earliest,
  )
}

const pathOf = (sessionId: string) =>
  `/api/admin/sessions/${encodeURIComponent(sessionId)}/check-ins`

export async function fetchDoor(sessionId: string, signal: AbortSignal) {
  const [session, attendance] = await Promise.all([
    getJson<SessionDetail>(`/api/sessions/${encodeURIComponent(sessionId)}`, signal),
    getJson<Attendance>(pathOf(sessionId), signal),
  ])
  return { session, attendance, isEarly: Date.parse(session.startsAt) - Date.now() > EARLY_MS }
}

const TIMEOUT_MS = 10_000

/** Không cho vào cũng là một câu trả lời, xem `result`. */
export async function checkIn(sessionId: string, code: string): Promise<CheckIn> {
  const response = await post(pathOf(sessionId), { code }, AbortSignal.timeout(TIMEOUT_MS))
  return (await response.json()) as CheckIn
}
