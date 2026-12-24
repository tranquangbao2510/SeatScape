import { ApiError, post } from '../api'
import { formatWait } from '../format'

/** Mã đã thử được, và tiền sau khi giảm. Tính lượt lúc trả tiền xong, nên mã vẫn có thể hết trước đó. */
export type Offer = { code: string; discount: number; total: number }

const PROBLEMS = {
  UNKNOWN: 'Không có mã này. Hãy xem lại từng chữ, từng số.',
  STOPPED: 'Mã này đã ngừng dùng.',
  EXPIRED: 'Mã này đã hết hạn.',
  USED_UP: 'Mã này đã hết lượt.',
  ALREADY_USED: 'Bạn đã dùng mã này rồi, mỗi người chỉ dùng được một lần.',
}

export const tryDiscount = async (sessionId: number, code: string) =>
  (await (await post(`/api/sessions/${sessionId}/discount`, { code })).json()) as Offer

/** Vì sao không dùng được mã, `null` nếu lỗi không phải do mã. */
export function explainDiscount(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null
  if (error.status === 429) {
    return `Bạn nhập sai mã quá nhiều lần. Hãy thử lại sau ${formatWait(error.retryAfter)}.`
  }
  const { discountProblem } = (error.body ?? {}) as { discountProblem?: keyof typeof PROBLEMS }
  return discountProblem ? PROBLEMS[discountProblem] : null
}
