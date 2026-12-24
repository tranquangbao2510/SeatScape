import { ApiError, getJson, post, put } from '../api'

/** Tới lượt chưa. Không kể người đứng trước mà đã đóng trang. */
export type Turn = {
  inside: boolean
  ahead: number
  /** Chưa tới giờ mở bán thì còn bao nhiêu mili giây, khi đó chưa ai có số thứ tự. */
  opensInMs: number | null
}

/** Các suất sắp diễn, kèm hàng chờ của từng suất. */
export type AdminQueue = {
  sessionId: number
  title: string
  venueName: string
  startsAt: string
  /** Giờ mở bán. `null` là đang bán. */
  opensAt: string | null
  /** Cho bao nhiêu người chọn ghế cùng lúc. `null` là không có hàng chờ. */
  maxInside: number | null
  inside: number
  waiting: number
}

/** Backend từ chối vì suất có hàng chờ và chưa tới lượt, hoặc lượt đã hết. */
export const mustQueue = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 403 &&
  (error.body as { mustQueue?: boolean } | null)?.mustQueue === true

/** Vào xếp hàng. Gọi lại thì vẫn đứng chỗ cũ, và tới lượt thì được vào. */
export async function joinQueue(sessionId: number, signal: AbortSignal) {
  const timeout = AbortSignal.timeout(10_000)
  const response = await post(
    `/api/sessions/${sessionId}/queue`,
    undefined,
    AbortSignal.any([signal, timeout]),
  )
  return (await response.json()) as Turn
}

export const fetchQueues = (_: null, signal?: AbortSignal) =>
  getJson<AdminQueue[]>('/api/admin/queues', signal)

/** `null` là tắt hàng chờ. */
export const setMaxInside = (sessionId: number, maxInside: number | null) =>
  put(`/api/admin/sessions/${sessionId}/queue`, { maxInside })
