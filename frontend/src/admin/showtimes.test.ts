import { expect, test } from 'vitest'
import { listStarts, MAX_NEW_SESSIONS, parseTimes, toDate, toVietnam } from './showtimes'

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
const LONG_AGO = new Date('2020-01-01')

test('giờ hiện ra để sửa là giờ Việt Nam, kể cả khi đã sang ngày khác so với giờ UTC', () => {
  expect(toVietnam(new Date('2026-12-31T17:05:00Z'))).toEqual({ date: '2027-01-01', time: '00:05' })
  expect(toDate('2027-01-01T00:05').toISOString()).toBe('2026-12-31T17:05:00.000Z')
})

test.each([
  ['19:30', ['19:30']],
  ['19h30, 10h; 9', ['09:00', '10:00', '19:30']],
  [' 10:00 10:00, ', ['10:00']],
  ['', []],
  ['24:00', null],
  ['19:60', null],
  ['19:3', null],
  ['tối', null],
])('đọc giờ gõ vào: "%s"', (text, times) => {
  expect(parseTimes(text)).toEqual(times)
})

test('chỉ lấy các thứ đã chọn, tính cả ngày đầu và ngày cuối', () => {
  // 26/12/2026 là Thứ Bảy.
  expect(listStarts('2026-12-26', '2027-01-02', [6], ['10:00', '19:30'], LONG_AGO)).toEqual([
    '2026-12-26T10:00',
    '2026-12-26T19:30',
    '2027-01-02T10:00',
    '2027-01-02T19:30',
  ])
})

test('bắt đầu từ hôm nay thì bỏ những giờ đã qua', () => {
  const now = new Date('2026-12-26T12:00:00+07:00')
  expect(listStarts('2026-12-26', '2026-12-27', EVERY_DAY, ['10:00', '19:30'], now)).toEqual([
    '2026-12-26T19:30',
    '2026-12-27T10:00',
    '2026-12-27T19:30',
  ])
})

test('gõ nhầm năm thì dừng sớm', () => {
  const starts = listStarts('2026-12-26', '9026-12-26', EVERY_DAY, ['10:00'], LONG_AGO)
  expect(starts).toHaveLength(MAX_NEW_SESSIONS + 1)
})
