import { formatMoney } from '../format'
import { seatCode } from './seatSelection'
import { distanceOf, reasons } from './seatView'
import type { Seat } from './venueLayout'

export type Pair<T> = readonly [T, T]

/** Lệch dưới chừng này điểm ở một tiêu chí thì mắt khó thấy khác, không nói ghế nào hơn. */
const NOTICEABLE = 5

export type ComparedRow = {
  name: string
  cells: Pair<{ words: string; measure: string }>
  /** Ghế nào hơn ở dòng này. `null` là ngang nhau, hoặc dòng chỉ để biết thêm. */
  better: 0 | 1 | null
  /** Hơn theo nghĩa nào, cho trình đọc màn hình. Bỏ trống là "tốt hơn". */
  betterLabel?: string
}

function higher([a, b]: Pair<number>, noticeable = 1): 0 | 1 | null {
  if (Math.abs(a - b) < noticeable) return null
  return a > b ? 0 : 1
}

/** Bảng so hai ghế. Mọi số đo và điểm đều lấy từ backend, ở đây chỉ đặt cạnh nhau. */
export function compareRows([a, b]: Pair<Seat>, prices?: Pair<number>): ComparedRow[] {
  const [ofA, ofB] = [reasons(a.view), reasons(b.view)]
  const rows: ComparedRow[] = ofA.map((left, i) => {
    const right = ofB[i]!
    return {
      name: left.name,
      cells: [left, right],
      better: higher([left.score, right.score], NOTICEABLE),
    }
  })
  // Rạp phim chấm cỡ màn hình thay cho khoảng cách, nhưng người mua vẫn muốn biết xa gần.
  if (a.view.scores.distance === null) {
    const cell = ({ view }: Seat) => ({ words: distanceOf(view), measure: '' })
    rows.unshift({ name: 'Khoảng cách', cells: [cell(a), cell(b)], better: null })
  }
  const scores = [a.view.score, b.view.score] as const
  const scoreCell = (score: number) => ({ words: `${score} điểm`, measure: '' })
  rows.unshift({
    name: 'Tầm nhìn',
    cells: [scoreCell(scores[0]), scoreCell(scores[1])],
    better: higher(scores),
  })
  if (prices) {
    const cell = (price: number) => ({ words: formatMoney(price), measure: '' })
    rows.unshift({
      name: 'Giá vé',
      cells: [cell(prices[0]), cell(prices[1])],
      better: higher([-prices[0], -prices[1]]),
      betterLabel: 'rẻ hơn',
    })
  }
  return rows
}

/** Trả lời "bỏ thêm tiền thì được gì" bằng một câu, ví dụ "Sàn A1 đắt hơn 300.000 ₫, hơn 12 điểm." */
export function verdict(seats: Pair<Seat>, prices?: Pair<number>): string {
  const scores = [seats[0].view.score, seats[1].view.score] as const
  const dearer = prices ? higher(prices) : null
  const subject = dearer ?? higher(scores) ?? 0
  const name = seatCode(seats[subject])
  const points = scores[subject] - scores[subject === 0 ? 1 : 0]

  if (prices && dearer !== null) {
    const extra = `${name} đắt hơn ${formatMoney(Math.abs(prices[0] - prices[1]))}`
    if (points > 0) return `${extra}, hơn ${points} điểm.`
    return points < 0 ? `${extra} mà kém ${-points} điểm.` : `${extra} mà bằng điểm.`
  }
  if (points === 0) return prices ? 'Hai ghế cùng giá và bằng điểm.' : 'Hai ghế bằng điểm.'
  return `${prices ? 'Cùng giá, ' : ''}${name} hơn ${points} điểm.`
}
