/** Backend không nhận nhiều hơn trong một lần. */
export const MAX_NEW_SESSIONS = 60

/** Thứ Hai đứng trước. `day` theo `Date.getUTCDay`. */
export const WEEKDAYS = [
  { day: 1, name: 'Thứ Hai' },
  { day: 2, name: 'Thứ Ba' },
  { day: 3, name: 'Thứ Tư' },
  { day: 4, name: 'Thứ Năm' },
  { day: 5, name: 'Thứ Sáu' },
  { day: 6, name: 'Thứ Bảy' },
  { day: 0, name: 'Chủ Nhật' },
]

const DAY_MS = 86_400_000

const vietnamClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Ngày và giờ ở Việt Nam, ví dụ `{ date: '2027-01-02', time: '19:30' }`. */
export function toVietnam(time: Date): { date: string; time: string } {
  const parts = new Map(vietnamClock.formatToParts(time).map(({ type, value }) => [type, value]))
  return {
    date: `${parts.get('year')}-${parts.get('month')}-${parts.get('day')}`,
    time: `${parts.get('hour')}:${parts.get('minute')}`,
  }
}

/** `start` là giờ Việt Nam, ví dụ "2027-01-02T19:30". Việt Nam không đổi giờ theo mùa. */
export const toDate = (start: string) => new Date(`${start}:00+07:00`)

/**
 * Đọc các giờ gõ cách nhau bằng dấu phẩy. Nhận cả "19:30", "19h30", "19h" và "19".
 *
 * @returns đã xếp thứ tự và bỏ giờ trùng, hoặc `null` nếu có chỗ không phải là giờ
 */
export function parseTimes(text: string): string[] | null {
  const times = new Set<string>()
  for (const word of text.split(/[\s,;]+/).filter(Boolean)) {
    const match = /^(\d{1,2})(?:[:h](\d{2})?)?$/i.exec(word)
    if (!match) return null
    const [hour, minute] = [Number(match[1]), Number(match[2] ?? 0)]
    if (hour > 23 || minute > 59) return null
    times.add(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`)
  }
  return [...times].sort()
}

/**
 * Mọi giờ bắt đầu từ ngày `from` tới hết ngày `to`, chỉ lấy các thứ trong `days` và bỏ những giờ đã
 * qua. Dừng lại khi vừa quá {@link MAX_NEW_SESSIONS}, để gõ nhầm năm cũng không treo trang.
 */
export function listStarts(
  from: string,
  to: string,
  days: readonly number[],
  times: readonly string[],
  now: Date,
): string[] {
  const starts: string[] = []
  const last = Date.parse(to)
  for (
    let day = Date.parse(from);
    day <= last && starts.length <= MAX_NEW_SESSIONS;
    day += DAY_MS
  ) {
    const date = new Date(day)
    if (!days.includes(date.getUTCDay())) continue
    for (const time of times) {
      const start = `${date.toISOString().slice(0, 10)}T${time}`
      if (toDate(start) > now) starts.push(start)
    }
  }
  return starts
}
