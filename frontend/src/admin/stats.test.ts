import { expect, test } from 'vitest'
import {
  axisTop,
  byEvent,
  byFill,
  formatDate,
  formatFill,
  formatShortMoney,
  type SessionSales,
} from './stats'

const sales = (sold: number, seats: number, revenue = 0) => ({ sold, seats, revenue })

test('tỉ lệ lấp đầy chỉ là 0% khi chưa bán vé nào, chỉ là 100% khi hết ghế', () => {
  expect(formatFill(sales(0, 2059))).toBe('0%')
  expect(formatFill(sales(1, 2059))).toBe('dưới 0,1%')
  expect(formatFill(sales(37, 150))).toBe('24,6%')
  expect(formatFill(sales(2058, 2059))).toBe('99,9%')
  expect(formatFill(sales(2059, 2059))).toBe('100%')
  expect(formatFill(sales(0, 0))).toBe('0%')
})

test('khu xếp theo phần ghế đã bán, không theo số vé', () => {
  const section = (name: string, sold: number, seats: number, revenue = 0) => ({
    venueName: 'Nhà hát',
    section: name,
    ...sales(sold, seats, revenue),
  })
  const sorted = byFill([
    section('To', 100, 1000),
    section('Nhỏ', 50, 100),
    section('Rẻ', 0, 10),
    section('Nhỏ mà đắt', 5, 10, 9),
  ])
  expect(sorted.map((it) => it.section)).toEqual(['Nhỏ mà đắt', 'Nhỏ', 'To', 'Rẻ'])
})

test('gộp các suất của một sự kiện, thu nhiều tiền lên trước', () => {
  const session = (id: number, eventId: number, revenue: number): SessionSales => ({
    id,
    eventId,
    title: `Sự kiện ${eventId}`,
    venueName: 'Rạp',
    startsAt: '2026-12-26T12:30:00Z',
    ...sales(1, 10, revenue),
  })
  expect(byEvent([session(1, 7, 100), session(2, 8, 150), session(3, 7, 100)])).toEqual([
    { id: 7, title: 'Sự kiện 7', sessionCount: 2, sold: 2, seats: 20, revenue: 200 },
    { id: 8, title: 'Sự kiện 8', sessionCount: 1, sold: 1, seats: 10, revenue: 150 },
  ])
})

test('đỉnh trục là số tròn không thấp hơn cột cao nhất', () => {
  expect(axisTop(0)).toBe(0)
  expect(axisTop(90_000)).toBe(100_000)
  expect(axisTop(100_000)).toBe(100_000)
  expect(axisTop(3_600_000)).toBe(4_000_000)
  expect(axisTop(41_000_000)).toBe(60_000_000)
})

test('số tiền viết gọn', () => {
  expect(formatShortMoney(0)).toBe('0')
  expect(formatShortMoney(50_000)).toBe('50 nghìn')
  expect(formatShortMoney(1_500_000)).toBe('1,5 triệu')
  expect(formatShortMoney(2_000_000_000)).toBe('2 tỷ')
})

test('ngày không lệch dù máy đặt múi giờ nào', () => {
  expect(formatDate('2026-12-24')).toBe('Thứ Năm, 24/12')
})
