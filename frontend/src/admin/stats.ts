import { getBlob, getJson } from '../api'

/** Bán được `sold` trong `seats` ghế, thu `revenue` đồng. */
export type Sales = { seats: number; sold: number; revenue: number }

export type SessionSales = Sales & {
  id: number
  eventId: number
  title: string
  venueName: string
  startsAt: string
}

/** Một khu của một phòng, gộp mọi suất. */
export type SectionSales = Sales & { venueName: string; section: string }

/** `date` là ngày mua theo giờ Việt Nam, dạng "2026-12-24". */
export type DaySales = { date: string; sold: number; revenue: number }

export type SalesStats = {
  /** Mọi sự kiện, không phụ thuộc đang lọc gì. */
  events: { id: number; title: string }[]
  sessions: SessionSales[]
  sections: SectionSales[]
  days: DaySales[]
  /** Vé đã huỷ, không nằm trong các số ở trên. Gồm cả vé của suất bị huỷ. */
  refunds: Refunds
}

export type Refunds = { tickets: number; amount: number }

// Kiểu Thuỵ Điển viết ngày dạng 2026-12-24, xếp theo tên file là đúng thứ tự.
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })

/** `query` là phần sau dấu hỏi của địa chỉ, ví dụ "eventId=3&when=UPCOMING". */
export const fetchStats = (query: string, signal: AbortSignal) =>
  getJson<SalesStats>(`/api/admin/stats?${query}`, signal)

/** Tải đúng các con số đó về máy, thành file Excel. */
export async function downloadStats(query: string): Promise<void> {
  const url = URL.createObjectURL(await getBlob(`/api/admin/stats/export?${query}`))
  const link = document.createElement('a')
  link.href = url
  link.download = `seatscape-thong-ke-${today.format(new Date())}.xlsx`
  link.click()
  // Bỏ ngay thì có trình duyệt chưa kịp đọc file.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export const sumSales = (parts: Sales[]): Sales =>
  parts.reduce(
    (total, { seats, sold, revenue }) => ({
      seats: total.seats + seats,
      sold: total.sold + sold,
      revenue: total.revenue + revenue,
    }),
    { seats: 0, sold: 0, revenue: 0 },
  )

export type EventSales = Sales & { id: number; title: string; sessionCount: number }

/** Gộp các suất của cùng một sự kiện, thu nhiều tiền lên trước. */
export function byEvent(sessions: SessionSales[]): EventSales[] {
  return [...new Set(sessions.map(({ eventId }) => eventId))]
    .map((id) => {
      const own = sessions.filter(({ eventId }) => eventId === id)
      return { id, title: own[0]!.title, sessionCount: own.length, ...sumSales(own) }
    })
    .sort((a, b) => b.revenue - a.revenue)
}

const fillOf = ({ sold, seats }: Sales) => (seats === 0 ? 0 : sold / seats)

/**
 * Khu bán được nhiều phần ghế nhất lên trước. Không xếp theo số vé, vì khu to thì lúc nào cũng nhiều
 * vé hơn khu nhỏ.
 */
export const byFill = (sections: SectionSales[]) =>
  [...sections].sort((a, b) => fillOf(b) - fillOf(a) || b.revenue - a.revenue)

const percent = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 })

/** Ví dụ "24,7%". Làm tròn xuống, để chỉ hiện "100%" khi thật sự hết ghế. */
export function formatFill(sales: Sales): string {
  const thousandths = Math.floor((sales.sold * 1000) / Math.max(1, sales.seats))
  if (sales.sold > 0 && thousandths === 0) return 'dưới 0,1%'
  return percent.format(thousandths / 1000)
}

const short = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 })

/** Ví dụ "1,5 triệu". Dùng cho vạch của biểu đồ, nơi không đủ chỗ ghi hết số không. */
export function formatShortMoney(dong: number): string {
  if (dong >= 1e9) return `${short.format(dong / 1e9)} tỷ`
  if (dong >= 1e6) return `${short.format(dong / 1e6)} triệu`
  if (dong >= 1e3) return `${short.format(dong / 1e3)} nghìn`
  return short.format(dong)
}

/** Đỉnh của trục: số tròn nhỏ nhất không thấp hơn `max`, mà chia đôi vẫn tròn. */
export function axisTop(max: number): number {
  if (max <= 0) return 0
  const unit = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 4, 6, 8, 10].find((step) => step * unit >= max)! * unit
}

// "2026-12-24" được đọc là nửa đêm giờ UTC, nên cũng phải viết ra theo giờ UTC thì mới không lệch ngày.
const day = new Intl.DateTimeFormat('vi-VN', {
  weekday: 'long',
  day: 'numeric',
  month: 'numeric',
  timeZone: 'UTC',
})
const dayOnly = new Intl.DateTimeFormat('vi-VN', {
  day: 'numeric',
  month: 'numeric',
  timeZone: 'UTC',
})

/** Ví dụ "Thứ Năm, 24/12". */
export const formatDate = (date: string) => day.format(new Date(date))

/** Ví dụ "24/12". */
export const formatShortDate = (date: string) => dayOnly.format(new Date(date))
