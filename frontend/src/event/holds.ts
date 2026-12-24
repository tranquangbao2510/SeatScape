import { del, getJson, post } from '../api'

/** Nhóm ghế mình đang giữ. */
export type Hold = {
  seatIds: number[]
  total: number
  /** Còn bao nhiêu mili giây, tính theo đồng hồ của database. */
  msLeft: number
}

/** Tình trạng ghế ngay lúc hỏi. Ghế không có trong ba danh sách là còn trống. */
export type Availability = {
  /** Giữ ghế được ngay lúc này. */
  onSale: boolean
  /** Chưa tới giờ mở bán thì còn bao nhiêu mili giây. `null` là đang bán hoặc đã ngừng bán. */
  opensInMs: number | null
  isCancelled: boolean
  /** Sơ đồ phòng đang ở bản nào. Mới hơn bản đã tải thì phải tải lại. */
  layoutRevision: number
  /** Suất đang ở bản nào, tăng khi quản trị đổi giá, giờ hay phòng. Khác bản đã tải thì tải lại. */
  sessionRevision: number
  /** Mỗi người giữ được mấy ghế. */
  maxSeats: number
  /** Ghế người khác đang giữ. */
  held: number[]
  sold: number[]
  myHold: Hold | null
  /**
   * Suất có hàng chờ thì còn được chọn ghế bao nhiêu mili giây. `null` là không có hàng chờ, hoặc đã
   * hết lượt và chỉ còn ở lại vì đang giữ ghế.
   */
  visitMsLeft: number | null
}

/** Đã diễn hoặc đã huỷ. Suất chưa tới giờ mở bán thì không tính. */
export const hasEnded = ({ onSale, opensInMs }: Availability) => !onSale && opensInMs === null

const path = (sessionId: number | string) => `/api/sessions/${encodeURIComponent(sessionId)}`

/** Backend trả lời trong vài mili giây. Lâu hơn chừng này là mạng hỏng, chờ nữa thì kẹt cả trang. */
const TIMEOUT_MS = 10_000

export const fetchAvailability = (sessionId: number | string, signal?: AbortSignal) => {
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  return getJson<Availability>(
    `${path(sessionId)}/availability`,
    signal ? AbortSignal.any([signal, timeout]) : timeout,
  )
}

/** Giữ đúng các ghế này, thay cho nhóm đang giữ nếu có. Được hết hoặc không được ghế nào. */
export async function holdSeats(sessionId: number, seatIds: readonly number[]) {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  const response = await post(`${path(sessionId)}/holds`, { seatIds }, signal)
  return (await response.json()) as Availability
}

export async function releaseSeats(sessionId: number) {
  const response = await del(`${path(sessionId)}/holds`, AbortSignal.timeout(TIMEOUT_MS))
  return (await response.json()) as Availability
}
