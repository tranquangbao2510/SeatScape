import { describe, expect, test } from 'vitest'
import { daysWithSessions, filterEvents, isFiltering, readFilter } from './eventFilter'
import type { EventSummary } from './events'

const event = (
  title: string,
  type: EventSummary['type'],
  ...sessions: [startsAt: string, minPrice: number][]
): EventSummary => ({
  id: 1,
  title,
  type,
  description: '',
  durationMinutes: 90,
  sessions: sessions.map(([startsAt, minPrice]) => ({ startsAt, minPrice, opensAt: null })),
})

const EVENTS = [
  event(
    'Tiệm Đồng Hồ Ngược',
    'MOVIE',
    ['2026-12-25T12:00:00+07:00', 55_000],
    ['2026-12-26T12:00:00+07:00', 120_000],
  ),
  // 1 giờ sáng Chủ Nhật ở Việt Nam, theo UTC vẫn là thứ Bảy.
  event('Đêm Gió Bến Sông', 'CONCERT', ['2026-12-26T18:00:00Z', 200_000]),
  event('Đêm Nhạc Sóng Ngầm', 'CONCERT', ['2027-01-02T20:00:00+07:00', 450_000]),
]

/** Thứ Sáu. */
const TODAY = '2026-12-25'

const find = (query: string, today = TODAY) =>
  filterEvents(EVENTS, readFilter(new URLSearchParams(query)), today).map(({ title }) => title)

const [CLOCK, RIVER, WAVE] = EVENTS.map(({ title }) => title)

describe('tìm theo tên', () => {
  test.each([
    ['dem', [RIVER, WAVE]],
    ['đêm', [RIVER, WAVE]],
    ['DONG HO', [CLOCK]],
    ['  song   dem ', [RIVER, WAVE]],
    ['ngược', [CLOCK]],
    // Bộ gõ trên máy Mac có thể tách dấu ra khỏi chữ.
    ['Ngầm'.normalize('NFD'), [WAVE]],
    ['ben song', [RIVER]],
    ['opera', []],
    ['   ', [CLOCK, RIVER, WAVE]],
  ])('"%s"', (q, titles) => {
    expect(find(String(new URLSearchParams({ q })))).toEqual(titles)
  })
})

test('lọc theo loại', () => {
  expect(find('type=MOVIE')).toEqual([CLOCK])
  expect(find('type=CONCERT&q=gio')).toEqual([RIVER])
})

test('lọc theo ngày ở Việt Nam', () => {
  expect(find('date=today')).toEqual([CLOCK])
  expect(find('date=2026-12-26')).toEqual([CLOCK])
  expect(find('date=2026-12-27')).toEqual([RIVER])
  expect(find('date=2027-01-01')).toEqual([])
})

test('ngày mai và cuối tuần tính từ hôm nay, kể cả lúc sang năm mới', () => {
  expect(find('date=tomorrow')).toEqual([CLOCK])
  expect(find('date=weekend')).toEqual([CLOCK, RIVER])
  expect(find('date=weekend', '2026-12-26')).toEqual([CLOCK, RIVER])
  expect(find('date=weekend', '2026-12-27')).toEqual([RIVER])
  expect(find('date=weekend', '2026-12-28')).toEqual([WAVE])
  expect(find('date=tomorrow', '2027-01-01')).toEqual([WAVE])
})

test('ngày và giá phải khớp trong cùng một suất', () => {
  expect(find('maxPrice=100000')).toEqual([CLOCK])
  expect(find('maxPrice=200000')).toEqual([CLOCK, RIVER])
  expect(find('maxPrice=100000&date=tomorrow')).toEqual([])

  const filter = readFilter(new URLSearchParams('date=tomorrow'))
  expect(filterEvents(EVENTS, filter, TODAY)[0]!.sessions).toEqual([EVENTS[0]!.sessions[1]])
})

test('giá trị lạ trên địa chỉ trang thì bỏ qua', () => {
  for (const query of [
    '',
    'type=toString',
    'date=constructor',
    'date=2026-13-45',
    'maxPrice=abc',
    'maxPrice=1',
    'q=%20',
  ]) {
    const filter = readFilter(new URLSearchParams(query))
    expect(isFiltering(filter), query).toBe(false)
  }
  expect(isFiltering(readFilter(new URLSearchParams('date=2026-12-26')))).toBe(true)
})

test('liệt kê những ngày có suất', () => {
  expect(daysWithSessions(EVENTS)).toEqual(['2026-12-25', '2026-12-26', '2026-12-27', '2027-01-02'])
})
