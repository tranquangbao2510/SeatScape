import { expect, test } from 'vitest'
import {
  formatCountdown,
  formatDay,
  formatMoney,
  formatPriceRange,
  formatTime,
  formatWait,
} from './format'

/** Intl dùng dấu cách không ngắt dòng. */
const plain = (text: string) => text.replaceAll('\u00a0', ' ')

test('tiền có dấu chấm ngăn hàng nghìn', () => {
  expect(plain(formatMoney(1_200_000))).toBe('1.200.000 ₫')
  expect(plain(formatPriceRange(90_000, 115_000))).toBe('90.000 ₫ đến 115.000 ₫')
  expect(plain(formatPriceRange(90_000, 90_000))).toBe('90.000 ₫')
})

test('giờ diễn hiện theo giờ Việt Nam, kể cả khi đã qua ngày khác', () => {
  expect(formatTime('2026-12-26T17:30:00Z')).toBe('00:30')
  expect(formatDay('2026-12-26T17:30:00Z')).toBe('Chủ Nhật, 27/12/2026')
})

test('thời gian chờ làm tròn lên', () => {
  expect(formatWait(59)).toBe('59 giây')
  expect(formatWait(60)).toBe('1 phút')
  expect(formatWait(841)).toBe('15 phút')
  expect(formatWait(3601)).toBe('2 giờ')
  expect(formatWait(null)).toBe('một lát')
})

test('đếm ngược dài thì có giờ, có ngày', () => {
  expect(formatCountdown(0)).toBe('0:00')
  expect(formatCountdown(581_000)).toBe('9:41')
  expect(formatCountdown(3_599_001)).toBe('1:00:00')
  expect(formatCountdown(7_781_000)).toBe('2:09:41')
  expect(formatCountdown(3 * 86_400_000 + 5000)).toBe('3 ngày 0:00:05')
})
