import { formatMoney, formatPriceRange } from '../format'
import { summarize } from '../venue/seatView'
import { rowName } from '../venue/seatSelection'
import type { Seat } from '../venue/venueLayout'
import type { AdviceProblem, Reason, SeatOption, SeatWishes } from './advisor'

/** Có nêu ý thích thì "đẹp nhất" là theo ý đó, không hẳn là ghế nhiều điểm nhất. */
const hasTaste = ({ distancePreference, priorities }: SeatWishes) =>
  distancePreference !== 'ANY' || priorities.length > 0

function reasonName(reason: Reason, wishes: SeatWishes): string {
  switch (reason) {
    case 'BEST_VIEW':
      return hasTaste(wishes) ? 'Hợp ý nhất' : 'Nhìn đẹp nhất'
    case 'BEST_VALUE':
      return 'Đáng tiền nhất'
    case 'CHEAPEST':
      return 'Rẻ nhất'
    case 'ALTERNATIVE':
      return 'Lựa chọn khác'
  }
}

/** Ví dụ "Đáng tiền nhất, rẻ nhất". Cả phòng một giá thì không khen rẻ. */
export function optionTitle(
  { reasons }: SeatOption,
  wishes: SeatWishes,
  prices: ReadonlyMap<number, number>,
): string {
  const hasOnePrice = new Set(prices.values()).size === 1
  const told = hasOnePrice
    ? reasons.filter((reason) => reason !== 'BEST_VALUE' && reason !== 'CHEAPEST')
    : reasons
  const shown: Reason[] = told.length > 0 ? told : ['ALTERNATIVE']
  const [first, ...rest] = shown.map((reason) => reasonName(reason, wishes))
  return [first, ...rest.map((name) => name.toLocaleLowerCase('vi-VN'))].join(', ')
}

/** Đặt giữa câu thì "Hàng" viết thường, còn tên khu như "Sàn" hay "VIP" thì giữ nguyên. */
export const inSentence = (name: string) => name.replace(/^Hàng /, 'hàng ')

/** Ví dụ "Hàng F, ghế 6 đến 9" hoặc "Hàng F, ghế 6 và 7; hàng G, ghế 6". */
export function groupName(seats: readonly Seat[]): string {
  const rows = new Map<string, Seat[]>()
  for (const seat of seats) {
    const row = rowName(seat)
    rows.set(row, [...(rows.get(row) ?? []), seat])
  }
  return [...rows]
    .map(([row, inRow], i) => `${i === 0 ? row : inSentence(row)}, ghế ${numbersText(inRow)}`)
    .join('; ')
}

function numbersText(seats: Seat[]): string {
  const numbers = seats.map(({ number }) => number)
  const first = numbers[0]!
  const last = numbers.at(-1)!
  // Số liên tiếp nhưng có lối đi ở giữa thì không phải một mạch ghế.
  const isOneRun =
    last - first === numbers.length - 1 && seats[0]!.segment === seats.at(-1)!.segment
  if (numbers.length > 2 && isOneRun) return `${first} đến ${last}`
  if (numbers.length === 1) return String(first)
  return `${numbers.slice(0, -1).join(', ')} và ${last}`
}

/** Vì sao nên chọn, viết từ số liệu có sẵn. Không có AI ở đây nên không có chi tiết bịa. */
export function explainOption(
  option: SeatOption,
  seats: readonly Seat[],
  prices: ReadonlyMap<number, number>,
  best: SeatOption,
): string[] {
  const each = seats.map((seat) => prices.get(seat.id) ?? 0)
  const perTicket = formatPriceRange(Math.min(...each), Math.max(...each))
  const isAlone = seats.length === 1
  const worst = seats.reduce((a, b) => (b.view.score < a.view.score ? b : a))

  const lines = isAlone
    ? [formatMoney(option.total), `Điểm tầm nhìn ${option.averageScore}: ${summarize(worst.view)}.`]
    : [
        `${formatMoney(option.total)} cho ${seats.length} ghế ${
          option.together ? 'liền nhau' : 'không liền nhau'
        }, ${perTicket} mỗi vé.`,
        `Điểm tầm nhìn trung bình ${option.averageScore}, ghế thấp nhất ${option.lowestScore}: ${summarize(worst.view)}.`,
      ]
  const saved = best.total - option.total
  if (option !== best && saved !== 0) lines.push(comparison(saved, best, option, isAlone))
  return lines
}

function comparison(saved: number, best: SeatOption, option: SeatOption, isAlone: boolean): string {
  const money = `${saved > 0 ? 'Rẻ' : 'Đắt'} hơn lựa chọn đầu ${formatMoney(Math.abs(saved))}`
  const points = best.averageScore - option.averageScore
  const score = isAlone ? 'điểm' : 'điểm trung bình'
  if (points === 0) return `${money}, ${score} ngang nhau.`
  return `${money}, ${score} ${points > 0 ? 'kém' : 'hơn'} ${Math.abs(points)}.`
}

/** Bấm một cái là nới đúng điều kiện đang chặn. */
type Fix = { label: string; change: Partial<Pick<SeatWishes, 'budget' | 'mustSitTogether'>> }

const SPLIT: Fix = { label: 'Cho ngồi tách nhau', change: { mustSitTogether: false } }

/** Điều kiện nào đang chặn, và nên nới điều kiện nào. */
export function explainProblem(
  problem: AdviceProblem,
  { partySize, budgetScope, mustSitTogether }: SeatWishes,
): { text: string; fixes: Fix[] } {
  const { blocker, freeSeats, longestRun, budgetNeeded, splitHelps } = problem
  switch (blocker) {
    case 'NOT_ENOUGH_SEATS':
      return {
        text:
          freeSeats === 0
            ? 'Suất này đã hết ghế trống.'
            : `Suất này chỉ còn ${freeSeats} ghế trống, không đủ cho ${partySize} người.`,
        fixes: [],
      }
    case 'NOT_TOGETHER': {
      const most = longestRun > 1 ? `, nhiều nhất là ${longestRun}` : ''
      const text = `Không còn chỗ nào có ${partySize} ghế liền nhau${most}.`
      return splitHelps
        ? { text, fixes: [SPLIT] }
        : { text: `${text} Ngồi tách ra thì vẫn vượt ngân sách.`, fixes: [] }
    }
    case 'BUDGET': {
      const budget = budgetNeeded!
      const seats = `${partySize} ghế${mustSitTogether ? ' liền nhau' : ''}`
      const needed =
        partySize === 1
          ? `Vé rẻ nhất còn lại là ${formatMoney(budget)}.`
          : budgetScope === 'PER_TICKET'
            ? `Muốn có ${seats} thì mỗi vé phải chi được tới ${formatMoney(budget)}.`
            : `${seats} rẻ nhất là ${formatMoney(budget)} cho cả nhóm.`
      const raise = { label: `Nâng lên ${formatMoney(budget)}`, change: { budget } }
      return {
        text: `Ngân sách chưa đủ. ${needed}`,
        fixes: splitHelps ? [raise, SPLIT] : [raise],
      }
    }
  }
}
