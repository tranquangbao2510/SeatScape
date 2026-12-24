import { formatDayKey } from '../format'
import { TYPE_NAMES, type EventSummary } from './events'

/** Đang lọc gì thì nằm trên địa chỉ trang, nên gửi link hay bấm lùi đều còn nguyên. */
export type EventFilter = {
  /** Đúng như đã gõ. */
  q: string
  type: EventSummary['type'] | null
  /** Một trong `NEAR_DAYS`, hoặc một ngày ở Việt Nam dạng "2026-12-26". */
  date: string | null
  /** Có vé từ chừng này đồng trở xuống. */
  maxPrice: number | null
}

export const NEAR_DAYS = {
  today: 'Hôm nay',
  tomorrow: 'Ngày mai',
  weekend: 'Cuối tuần này',
} as const

export const MAX_PRICES = [100_000, 200_000, 500_000, 1_000_000]

/** Địa chỉ gõ tay thì gì cũng có thể có. Giá trị lạ coi như không lọc. */
export function readFilter(params: URLSearchParams): EventFilter {
  const type = params.get('type')
  const date = params.get('date')
  const maxPrice = Number(params.get('maxPrice'))
  return {
    q: params.get('q') ?? '',
    type: type !== null && Object.hasOwn(TYPE_NAMES, type) ? (type as EventSummary['type']) : null,
    date: date !== null && (Object.hasOwn(NEAR_DAYS, date) || isDay(date)) ? date : null,
    maxPrice: MAX_PRICES.includes(maxPrice) ? maxPrice : null,
  }
}

const isDay = (text: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00Z`))

export const isFiltering = ({ q, type, date, maxPrice }: EventFilter) =>
  toWords(q).length > 0 || type !== null || date !== null || maxPrice !== null

/** Bỏ dấu, bỏ hoa thường: "Đêm Gió" thành "dem gio". Chữ đ không phải là d thêm dấu nên đổi riêng. */
const toPlain = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('đ', 'd')

const toWords = (text: string) => toPlain(text).split(/\s+/).filter(Boolean)

/**
 * Các sự kiện khớp với bộ lọc. Mỗi sự kiện chỉ còn những suất đúng ngày và đúng giá: có suất rẻ hôm nay
 * và suất đắt ngày mai thì không khớp với "vé rẻ ngày mai".
 *
 * @param today hôm nay ở Việt Nam, dạng "2026-12-26"
 */
export function filterEvents(
  events: EventSummary[],
  { q, type, date, maxPrice }: EventFilter,
  today: string,
): EventSummary[] {
  const words = toWords(q)
  const days = date && daysOf(date, today)
  return events
    .filter((event) => type === null || event.type === type)
    .filter(({ title }) => words.every((word) => toPlain(title).includes(word)))
    .map((event) => ({
      ...event,
      sessions: event.sessions.filter(
        ({ startsAt, minPrice }) =>
          (!days || days.includes(formatDayKey(startsAt))) &&
          (maxPrice === null || minPrice <= maxPrice),
      ),
    }))
    .filter(({ sessions }) => sessions.length > 0)
}

function daysOf(date: string, today: string): string[] {
  if (date === 'today') return [today]
  if (date === 'tomorrow') return [addDays(today, 1)]
  if (date === 'weekend') {
    // Chủ Nhật là 0. Đang là Chủ Nhật thì cuối tuần này chỉ còn hôm nay.
    const weekday = new Date(today).getUTCDay()
    return weekday === 0 ? [today] : [addDays(today, 6 - weekday), addDays(today, 7 - weekday)]
  }
  return [date]
}

function addDays(day: string, count: number): string {
  const date = new Date(day)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

/** Những ngày có suất, theo thứ tự. */
export const daysWithSessions = (events: EventSummary[]): string[] =>
  [
    ...new Set(events.flatMap(({ sessions }) => sessions.map((it) => formatDayKey(it.startsAt)))),
  ].sort()
