import { getJson, post } from '../api'
import type { SessionDetail } from '../event/events'
import type { OrderedSeat } from '../order/orders'
import { seatCode } from '../venue/seatSelection'

/** Một vé đã được quét cho vào. */
export type Admission = {
  ticketId: number
  seat: OrderedSeat
  usedAt: string
  /** Email người quét, `null` nếu vé được quét từ trước khi app ghi lại. */
  usedBy: string | null
}

/** Một lần trả vé quét nhầm. */
export type TicketReturn = {
  /** Lần quét nhầm. */
  admission: Admission
  returnedAt: string
  returnedBy: string
  reason: string
}

export type DoorLog = {
  /** Các vé đang được tính là đã vào, mới quét lên trước. */
  admitted: Admission[]
  /** Mới trả lên trước. */
  returned: TicketReturn[]
}

const pathOf = (sessionId: string) => `/api/admin/sessions/${encodeURIComponent(sessionId)}/returns`

export async function fetchReturns(sessionId: string, signal: AbortSignal) {
  const [session, log] = await Promise.all([
    getJson<SessionDetail>(`/api/sessions/${encodeURIComponent(sessionId)}`, signal),
    getJson<DoorLog>(pathOf(sessionId), signal),
  ])
  return { session, log }
}

/** Kèm giờ quét, để không xoá nhầm một lần vào mới hơn. Trả về danh sách mới. */
export const giveBack = async (
  sessionId: string,
  { ticketId, usedAt }: Admission,
  reason: string,
) => (await (await post(pathOf(sessionId), { ticketId, usedAt, reason })).json()) as DoorLog

const plain = (text: string) => text.toLowerCase().replaceAll(/\s/g, '')

/** Tìm theo số vé hoặc tên ghế, ví dụ "12", "c7", "tầng 1 c7". Để trống là lấy hết. */
export function findAdmissions(admitted: Admission[], typed: string): Admission[] {
  const wanted = plain(typed)
  return admitted.filter(
    ({ ticketId, seat }) => String(ticketId) === wanted || plain(seatCode(seat)).includes(wanted),
  )
}
