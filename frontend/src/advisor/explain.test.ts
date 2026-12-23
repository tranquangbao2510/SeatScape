import { describe, expect, test } from 'vitest'
import { testView } from '../venue/testLayout'
import type { Seat } from '../venue/venueLayout'
import type { AdviceProblem, SeatOption, SeatWishes } from './advisor'
import { explainOption, explainProblem, groupName, optionTitle } from './explain'

const seat = (row: string, number: number, section = 'MAIN', score = 90, segment = 1): Seat => ({
  id: row.charCodeAt(0) * 100 + number,
  section,
  row,
  number,
  x: 0,
  y: 0,
  z: 5,
  yaw: 0,
  segment,
  view: { ...testView, score },
})

const WISHES: SeatWishes = {
  partySize: 2,
  budget: null,
  budgetScope: null,
  mustSitTogether: true,
  distancePreference: 'ANY',
  priorities: [],
}

/** Bộ định dạng tiền dùng dấu cách không ngắt dòng. */
const plain = (text: string) => text.replaceAll('\u00a0', ' ')

test.each([
  [[seat('F', 6)], 'Hàng F, ghế 6'],
  [[seat('F', 6), seat('F', 7)], 'Hàng F, ghế 6 và 7'],
  [[seat('F', 6), seat('F', 7), seat('F', 8)], 'Hàng F, ghế 6 đến 8'],
  [[seat('F', 6), seat('F', 7), seat('F', 9)], 'Hàng F, ghế 6, 7 và 9'],
  // Lối đi nằm giữa ghế 8 và 9.
  [[seat('F', 7), seat('F', 8), seat('F', 9, 'MAIN', 90, 2)], 'Hàng F, ghế 7, 8 và 9'],
  [[seat('F', 6), seat('G', 6), seat('G', 7)], 'Hàng F, ghế 6; hàng G, ghế 6 và 7'],
  [
    [seat('A', 1, 'Tầng 1'), seat('A', 1, 'Tầng 2')],
    'Tầng 1, hàng A, ghế 1; Tầng 2, hàng A, ghế 1',
  ],
])('gọi tên nhóm ghế', (seats, name) => {
  expect(groupName(seats)).toBe(name)
})

describe('lời giải thích', () => {
  const best: SeatOption = {
    reasons: ['BEST_VIEW'],
    seatIds: [],
    total: 230_000,
    together: true,
    averageScore: 97,
    lowestScore: 96,
  }

  test('có nêu ý thích thì gọi là hợp ý nhất, không gọi là đẹp nhất', () => {
    const option: SeatOption = { ...best, reasons: ['BEST_VIEW', 'CHEAPEST'] }
    const prices = new Map([
      [1, 50_000],
      [2, 90_000],
    ])
    expect(optionTitle(option, WISHES, prices)).toBe('Nhìn đẹp nhất, rẻ nhất')
    expect(optionTitle(option, { ...WISHES, priorities: ['CENTER'] }, prices)).toBe(
      'Hợp ý nhất, rẻ nhất',
    )
  })

  test('cả phòng một giá thì không khen là rẻ nhất', () => {
    const prices = new Map([
      [1, 50_000],
      [2, 50_000],
    ])
    expect(optionTitle({ ...best, reasons: ['BEST_VIEW', 'CHEAPEST'] }, WISHES, prices)).toBe(
      'Nhìn đẹp nhất',
    )
    expect(optionTitle({ ...best, reasons: ['CHEAPEST'] }, WISHES, prices)).toBe('Lựa chọn khác')
  })

  test('nói giá, điểm, ghế kém nhất và so với lựa chọn đầu', () => {
    const seats = [seat('D', 7, 'MAIN', 95), seat('D', 8, 'MAIN', 89)]
    const prices = new Map(seats.map(({ id }) => [id, 90_000]))
    const option = { ...best, total: 180_000, averageScore: 92, lowestScore: 89 }

    expect(explainOption(option, seats, prices, best).map(plain)).toEqual([
      '180.000 ₫ cho 2 ghế liền nhau, 90.000 ₫ mỗi vé.',
      'Điểm tầm nhìn trung bình 92, ghế thấp nhất 89: màn hình vừa tầm mắt, hơi lệch trái, ít bị che.',
      'Rẻ hơn lựa chọn đầu 50.000 ₫, điểm trung bình kém 5.',
    ])
    expect(explainOption(best, seats, prices, best)).toHaveLength(2)
    expect(plain(explainOption({ ...best, total: 250_000 }, seats, prices, best)[2]!)).toBe(
      'Đắt hơn lựa chọn đầu 20.000 ₫, điểm trung bình ngang nhau.',
    )
  })

  test('đi một mình thì không nói tới cả nhóm', () => {
    const alone = seat('D', 7)
    const lines = explainOption(
      { ...best, total: 90_000, averageScore: 90, lowestScore: 90 },
      [alone],
      new Map([[alone.id, 90_000]]),
      { ...best, total: 115_000 },
    )
    expect(lines.map(plain)).toEqual([
      '90.000 ₫',
      'Điểm tầm nhìn 90: màn hình vừa tầm mắt, hơi lệch trái, ít bị che.',
      'Rẻ hơn lựa chọn đầu 25.000 ₫, điểm kém 7.',
    ])
  })
})

describe('không có gợi ý nào', () => {
  const PROBLEM: AdviceProblem = {
    blocker: 'BUDGET',
    freeSeats: 20,
    longestRun: 3,
    budgetNeeded: 180_000,
    splitHelps: false,
  }

  test('thiếu tiền thì nói cần bao nhiêu và cho nâng lên đúng số đó', () => {
    const { text, fixes } = explainProblem(PROBLEM, { ...WISHES, budgetScope: 'TOTAL' })
    expect(plain(text)).toBe('Ngân sách chưa đủ. 2 ghế liền nhau rẻ nhất là 180.000 ₫ cho cả nhóm.')
    expect(fixes.map(({ change }) => change)).toEqual([{ budget: 180_000 }])

    const perTicket = { ...WISHES, budgetScope: 'PER_TICKET', mustSitTogether: false } as const
    expect(plain(explainProblem(PROBLEM, perTicket).text)).toMatch(
      /Muốn có 2 ghế thì mỗi vé phải chi được tới 180\.000 ₫\.$/,
    )
    const alone = { ...WISHES, partySize: 1, budgetScope: 'TOTAL' } as const
    expect(plain(explainProblem(PROBLEM, alone).text)).toMatch(
      /Vé rẻ nhất còn lại là 180\.000 ₫\.$/,
    )
  })

  test('chỉ khuyên ngồi tách khi ngồi tách thật sự có ghế', () => {
    const problem: AdviceProblem = { ...PROBLEM, blocker: 'NOT_TOGETHER', budgetNeeded: null }
    expect(explainProblem(problem, WISHES).fixes).toEqual([])
    expect(explainProblem({ ...problem, splitHelps: true }, WISHES).fixes).toHaveLength(1)
    expect(explainProblem({ ...problem, splitHelps: true, longestRun: 1 }, WISHES).text).toBe(
      'Không còn chỗ nào có 2 ghế liền nhau.',
    )
  })

  test('hết ghế thì không khuyên gì thêm', () => {
    const problem: AdviceProblem = { ...PROBLEM, blocker: 'NOT_ENOUGH_SEATS', freeSeats: 1 }
    expect(explainProblem(problem, WISHES)).toEqual({
      text: 'Suất này chỉ còn 1 ghế trống, không đủ cho 2 người.',
      fixes: [],
    })
  })
})
