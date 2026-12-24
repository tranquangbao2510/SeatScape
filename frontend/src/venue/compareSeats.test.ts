import { expect, test } from 'vitest'
import { compareRows, verdict } from './compareSeats'
import { cinemaLayout, testView } from './testLayout'
import type { Seat, SeatView } from './venueLayout'

const { seats } = cinemaLayout(2)

function seatWith(
  index: number,
  view: Partial<SeatView>,
  scores: Partial<SeatView['scores']> = {},
) {
  const changed = { ...testView, ...view, scores: { ...testView.scores, ...scores } }
  return { ...seats[index]!, view: changed } satisfies Seat
}

const textOf = (text: string) => text.replaceAll('\u00a0', ' ')

test('nói rõ bỏ thêm bao nhiêu tiền thì được thêm hay mất đi mấy điểm', () => {
  const good = seatWith(0, { score: 85 })
  const poor = seatWith(3, { score: 54 })
  const say = (...args: Parameters<typeof verdict>) => textOf(verdict(...args))

  expect(say([good, poor], [800_000, 500_000])).toBe('A1 đắt hơn 300.000 ₫, hơn 31 điểm.')
  // Ghế nào đứng trước cũng ra cùng một câu.
  expect(say([poor, good], [500_000, 800_000])).toBe('A1 đắt hơn 300.000 ₫, hơn 31 điểm.')
  expect(say([good, poor], [500_000, 800_000])).toBe('B2 đắt hơn 300.000 ₫ mà kém 31 điểm.')
  expect(say([good, good], [500_000, 800_000])).toBe('A1 đắt hơn 300.000 ₫ mà bằng điểm.')
  expect(say([poor, good], [500_000, 500_000])).toBe('Cùng giá, A1 hơn 31 điểm.')
  expect(say([good, good], [500_000, 500_000])).toBe('Hai ghế cùng giá và bằng điểm.')
  expect(say([poor, good])).toBe('A1 hơn 31 điểm.')
  expect(say([good, good])).toBe('Hai ghế bằng điểm.')
})

test('mỗi dòng nói ghế nào hơn, lệch không đáng kể thì coi như ngang nhau', () => {
  const near = seatWith(0, { distance: 8.9, cValueMm: 31 }, { distance: 96, cValueMm: 24 })
  const far = seatWith(
    3,
    { distance: 38.01, cValueMm: 283 },
    { distance: 36, cValueMm: 100, elevationAngle: 90 },
  )
  const rows = compareRows([near, far], [800_000, 500_000])

  expect(rows.map(({ name, better }) => [name, better])).toEqual([
    ['Giá vé', 1],
    ['Tầm nhìn', null],
    ['Khoảng cách', 0],
    ['Độ lệch', null],
    ['Ngước hay cúi', null],
    ['Che khuất', 1],
  ])
  expect(rows[2]!.cells.map(({ measure }) => measure)).toEqual(['cách 8,9 m', 'cách 38,01 m'])
})

test('rạp phim không chấm khoảng cách nhưng vẫn cho biết xa gần, chỉ xem phòng thì không có giá', () => {
  const rows = compareRows([seatWith(0, { distance: 8 }), seatWith(3, { distance: 15.5 })])
  expect(rows.map(({ name }) => name)).toEqual([
    'Tầm nhìn',
    'Khoảng cách',
    'Cỡ màn hình',
    'Độ lệch',
    'Ngước hay cúi',
    'Che khuất',
  ])
  expect(rows[1]).toEqual({
    name: 'Khoảng cách',
    cells: [
      { words: 'cách 8 m', measure: '' },
      { words: 'cách 15,5 m', measure: '' },
    ],
    better: null,
  })
})
