import { expect, test } from 'vitest'
import { bandOf, distanceText, reasons, summarize } from './seatView'
import { testView } from './testLayout'
import type { SeatView } from './venueLayout'

function viewWith(changes: Partial<SeatView>, scores: Partial<SeatView['scores']>): SeatView {
  return { ...testView, ...changes, scores: { ...testView.scores, ...scores } }
}

test('mức điểm đổi đúng ở ranh giới', () => {
  expect([100, 90, 89, 80, 70, 60, 59, 0].map((score) => bandOf(score).min)).toEqual([
    90, 90, 80, 80, 70, 60, 0, 0,
  ])
})

test('nêu đúng bên lệch, cỡ màn hình và hướng nhìn', () => {
  const frontRight = viewWith(
    { horizontalAngle: 90, offAxisAngle: 42, elevationAngle: 26, cValueMm: null },
    { horizontalAngle: 30, offAxisAngle: 29, elevationAngle: 37, cValueMm: 100 },
  )
  expect(summarize(frontRight)).toBe(
    'màn hình quá lớn, lệch phải nhiều, không có ai phía trước, phải ngước lên nhiều',
  )

  const farBack = viewWith(
    { horizontalAngle: 22, offAxisAngle: 0, elevationAngle: -24, cValueMm: 130 },
    { horizontalAngle: 51, offAxisAngle: 100, elevationAngle: 55, cValueMm: 33 },
  )
  expect(summarize(farBack)).toBe(
    'màn hình hơi nhỏ, chính giữa, có thể bị che một phần, phải nhìn xuống',
  )
})

test('mỗi tiêu chí có lời, số đo và điểm', () => {
  expect(reasons(testView)).toEqual([
    { name: 'Cỡ màn hình', words: 'màn hình vừa tầm mắt', measure: 'chiếm 45,5°', score: 100 },
    { name: 'Độ lệch', words: 'hơi lệch trái', measure: '18,8°', score: 78 },
    { name: 'Ngước hay cúi', words: 'ngước nhẹ', measure: 'lên 4,4°', score: 94 },
    {
      name: 'Che khuất',
      words: 'ít bị che',
      measure: 'tầm nhìn cao hơn mắt người trước 176 mm',
      score: 81,
    },
  ])
  const blocked = viewWith({ cValueMm: -77 }, { cValueMm: 0 })
  expect(reasons(blocked)[3]?.measure).toBe('tầm nhìn thấp hơn mắt người trước 77 mm')
  const level = viewWith({ cValueMm: 0, elevationAngle: 0 }, { cValueMm: 0, elevationAngle: 100 })
  expect(reasons(level).map(({ words, measure }) => `${words}, ${measure}`)).toEqual([
    'màn hình vừa tầm mắt, chiếm 45,5°',
    'hơi lệch trái, 18,8°',
    'gần ngang tầm mắt, 0°',
    'dễ bị che, tầm nhìn ngang mắt người trước',
  ])
})

test('phòng concert chấm khoảng cách thay cho cỡ màn hình', () => {
  const far = viewWith({ distance: 31.25 }, { distance: 52, horizontalAngle: null })
  expect(reasons(far)[0]).toEqual({
    name: 'Khoảng cách',
    words: 'xa sân khấu',
    measure: 'cách 31,25 m',
    score: 52,
  })
  expect(reasons(far)).toHaveLength(4)
  expect(summarize(far)).toBe('xa sân khấu, hơi lệch trái, ít bị che')
  // Đã có dòng riêng trong bảng thì không nhắc lại, và không nói tới màn hình.
  expect(distanceText(far)).toBe('')
  expect(distanceText(testView)).toBe('Cách tâm màn hình 10,3 m. ')
})
