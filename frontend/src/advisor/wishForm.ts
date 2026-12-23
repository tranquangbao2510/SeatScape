import type { BudgetScope, ParsedWishes, SeatWishes } from './advisor'

/** Những gì đang nằm trên form, có thể còn thiếu hoặc gõ dở. */
export type WishDraft = Omit<SeatWishes, 'partySize' | 'budget' | 'budgetScope'> & {
  partySize: string
  budget: string
  budgetScope: Exclude<BudgetScope, 'UNKNOWN'> | null
}

export const EMPTY_DRAFT: WishDraft = {
  partySize: '2',
  budget: '',
  budgetScope: null,
  mustSitTogether: true,
  distancePreference: 'ANY',
  priorities: [],
}

const MIN_BUDGET = 1000

export const formatBudget = (dong: number) => dong.toLocaleString('vi-VN')

/** Điều câu nói chưa rõ thì để trống, để người dùng tự điền. */
export const draftOf = (parsed: ParsedWishes): WishDraft => ({
  ...parsed,
  partySize: parsed.partySize?.toString() ?? '',
  budget: parsed.budget === null ? '' : formatBudget(parsed.budget),
  budgetScope: parsed.budgetScope === 'UNKNOWN' ? null : parsed.budgetScope,
})

/** Câu nói không nhắc gì tới chỗ ngồi. */
export const isBlank = (parsed: ParsedWishes) =>
  parsed.partySize === null &&
  parsed.budget === null &&
  parsed.mustSitTogether &&
  parsed.distancePreference === 'ANY' &&
  parsed.priorities.length === 0

const THOUSAND = 1000
const MILLION = 1_000_000

/** "500k", "500 nghìn", "1,5 triệu", "1tr5". `NaN` nếu không viết kiểu này. */
function readShorthand(text: string): number {
  const thousands = /^(\d{1,6}) ?(?:k|nghìn|ngàn)$/i.exec(text)
  if (thousands) return Number(thousands[1]) * THOUSAND
  const millions = /^(\d{1,3})(?:[.,](\d{1,2}))? ?(?:tr|triệu)$/i.exec(text)
  // "1tr5" là một triệu rưỡi.
  const spoken = /^(\d{1,3}) ?(?:tr|triệu) ?(\d)$/i.exec(text)
  const [, whole, part = '0'] = millions ?? spoken ?? []
  // Ghép số nguyên trước rồi mới nhân, để không có sai số lẻ.
  return whole === undefined ? NaN : (Number(whole + part) * MILLION) / 10 ** part.length
}

/**
 * Nhận "2000000", "2.000.000", "2.000.000 đ", "2,000,000 VND" và kiểu viết tắt như "500k". `NaN` nếu
 * không phải số tiền, kể cả "500.00": bỏ dấu chấm đi thì ra 50.000, sai mà người dùng không biết.
 */
function readBudget(text: string): number {
  const amount = text.trim().replace(/\s*(?:₫|đ|d|đồng|vn[dđ])$/i, '')
  const isPlain = /^\d{1,12}$/.test(amount)
  const isGrouped = /^\d{1,3}([., \u00a0])\d{3}(?:\1\d{3}){0,2}$/.test(amount)
  return isPlain || isGrouped ? Number(amount.replace(/\D/g, '')) : readShorthand(amount)
}

export type DraftProblems = { partySize?: string; budget?: string; budgetScope?: string }

/** Bộ lọc hoàn chỉnh, hoặc những câu cần hỏi lại. */
export function readDraft(
  draft: WishDraft,
  maxSeats: number,
): { wishes: SeatWishes; problems: null } | { wishes: null; problems: DraftProblems } {
  const problems: DraftProblems = {}

  const partySize = Number(draft.partySize)
  if (draft.partySize.trim() === '') problems.partySize = 'Bạn đi mấy người?'
  else if (!Number.isInteger(partySize) || partySize < 1) {
    problems.partySize = 'Nhập số người, từ 1 trở lên.'
  } else if (partySize > maxSeats) {
    problems.partySize = `Mỗi lần chỉ chọn được tối đa ${maxSeats} ghế.`
  }

  const budget = draft.budget.trim() === '' ? null : readBudget(draft.budget)
  if (budget !== null && !(budget >= MIN_BUDGET)) {
    problems.budget = 'Nhập số tiền, ví dụ 500.000, 500k hoặc 1 triệu.'
  }
  // Đi một mình thì cả nhóm hay mỗi vé cũng như nhau.
  const budgetScope = budget === null ? null : partySize === 1 ? 'TOTAL' : draft.budgetScope
  if (budget !== null && budgetScope === null) {
    problems.budgetScope = 'Số tiền này là cho cả nhóm hay cho mỗi vé?'
  }

  if (Object.keys(problems).length > 0) return { wishes: null, problems }
  return { wishes: { ...draft, partySize, budget, budgetScope }, problems: null }
}
