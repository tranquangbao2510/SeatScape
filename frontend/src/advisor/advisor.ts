import { getJson, post } from '../api'

/** `UNKNOWN` là câu nói chưa rõ, phải hỏi lại chứ không đoán. */
export type BudgetScope = 'TOTAL' | 'PER_TICKET' | 'UNKNOWN'
export type DistancePreference = 'ANY' | 'NEAR' | 'MEDIUM' | 'FAR'
export type Priority = 'CENTER' | 'CLEAR_VIEW' | 'EASY_ON_NECK'

/** Bộ lọc đủ để đi tìm ghế. */
export type SeatWishes = {
  partySize: number
  /** Đồng. `null` là không giới hạn. */
  budget: number | null
  budgetScope: Exclude<BudgetScope, 'UNKNOWN'> | null
  mustSitTogether: boolean
  distancePreference: DistancePreference
  priorities: Priority[]
}

/** Những gì AI hiểu được từ một câu. Câu không nói tới thì là `null`. */
export type ParsedWishes = Omit<SeatWishes, 'partySize' | 'budgetScope'> & {
  partySize: number | null
  budgetScope: BudgetScope | null
}

export type Reason = 'BEST_VIEW' | 'BEST_VALUE' | 'CHEAPEST' | 'ALTERNATIVE'

export type SeatOption = {
  /** Một nhóm ghế có thể vừa đẹp nhất vừa rẻ nhất. */
  reasons: Reason[]
  /** Theo thứ tự ghế trong phòng. */
  seatIds: number[]
  total: number
  together: boolean
  averageScore: number
  lowestScore: number
}

/** Điều kiện nào đang chặn, và nới ra tới đâu thì có ghế. */
export type AdviceProblem = {
  blocker: 'NOT_ENOUGH_SEATS' | 'NOT_TOGETHER' | 'BUDGET'
  freeSeats: number
  longestRun: number
  /** Cùng kiểu với ngân sách đã nhập: cả nhóm hoặc mỗi vé. */
  budgetNeeded: number | null
  /** Cho ngồi tách là có ghế ngay. */
  splitHelps: boolean
}

export type SeatAdvice = { options: SeatOption[]; problem: AdviceProblem | null }

const TIMEOUT_MS = 10_000
/** Backend chờ AI tối đa 14 giây, tính cả lần gọi lại. */
const AI_TIMEOUT_MS = 17_000

/** Có gõ câu nói được không, hay chỉ có bộ lọc. */
export const fetchUnderstandsText = async (_: null, signal: AbortSignal) =>
  (await getJson<{ understandsText: boolean }>('/api/advisor', signal)).understandsText

export async function parseSentence(text: string): Promise<ParsedWishes> {
  const response = await post('/api/advisor/parse', { text }, AbortSignal.timeout(AI_TIMEOUT_MS))
  return (await response.json()) as ParsedWishes
}

export async function fetchAdvice(sessionId: number, wishes: SeatWishes): Promise<SeatAdvice> {
  const path = `/api/sessions/${sessionId}/recommendations`
  const response = await post(path, wishes, AbortSignal.timeout(TIMEOUT_MS))
  return (await response.json()) as SeatAdvice
}
