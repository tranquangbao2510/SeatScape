const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })

// Khán phòng ở Việt Nam, nên giờ diễn luôn là giờ Việt Nam dù máy người xem đặt múi giờ khác.
const timeZone = 'Asia/Ho_Chi_Minh'
const time = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone })
const exactTime = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone,
})
const day = new Intl.DateTimeFormat('vi-VN', {
  weekday: 'long',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone,
})

/** Ví dụ "115.000 ₫". */
export const formatMoney = (dong: number) => money.format(dong)

const shortDay = new Intl.DateTimeFormat('vi-VN', {
  weekday: 'long',
  day: 'numeric',
  month: 'numeric',
  timeZone,
})

/** Ví dụ "90.000 ₫ đến 115.000 ₫", hoặc một số nếu hai đầu bằng nhau. */
export const formatPriceRange = (min: number, max: number) =>
  min === max ? formatMoney(min) : `${formatMoney(min)} đến ${formatMoney(max)}`

/** Ví dụ "19:30". Nhận thời điểm dạng ISO từ backend. */
export const formatTime = (iso: string) => time.format(new Date(iso))

/** Ví dụ "Thứ Bảy, 26/12/2026". */
export const formatDay = (iso: string) => day.format(new Date(iso))

/** Ví dụ "Thứ Bảy, 26/12". Dùng cho suất trong vài tuần tới, khỏi cần năm. */
export const formatShortDay = (iso: string) => shortDay.format(new Date(iso))

// Lịch Thuỵ Điển viết ngày theo đúng dạng năm-tháng-ngày.
const dayKey = new Intl.DateTimeFormat('sv-SE', { timeZone })

/** Ngày ở Việt Nam dạng "2026-12-26", để so sánh và để trên địa chỉ trang. */
export const formatDayKey = (iso: string) => dayKey.format(new Date(iso))

/** Ví dụ "19:30, Thứ Bảy, 26/12/2026". */
export const formatWhen = (iso: string) => `${formatTime(iso)}, ${formatDay(iso)}`

/** Ví dụ "19:30:05, Thứ Bảy, 26/12/2026". */
export const formatExactWhen = (iso: string) =>
  `${exactTime.format(new Date(iso))}, ${formatDay(iso)}`

/** Ví dụ "10:00, Thứ Bảy, 26/12". Dùng cho giờ mở bán. */
export const formatOpening = (iso: string) => `${formatTime(iso)}, ${formatShortDay(iso)}`

/**
 * Ví dụ "9:41", "2:09:41" hoặc "3 ngày 2:09:41". Làm tròn lên, để chỉ hiện "0:00" khi thật sự đã hết
 * giờ.
 */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const [days, hours, minutes, seconds] = [
    Math.floor(total / 86_400),
    Math.floor(total / 3600) % 24,
    Math.floor(total / 60) % 60,
    total % 60,
  ]
  const twoDigits = (value: number) => String(value).padStart(2, '0')
  if (total < 3600) return `${minutes}:${twoDigits(seconds)}`
  const clock = `${hours}:${twoDigits(minutes)}:${twoDigits(seconds)}`
  return days > 0 ? `${days} ngày ${clock}` : clock
}

/** Ví dụ "40 giây", "15 phút", "3 giờ". Làm tròn lên. `null` là không rõ phải chờ bao lâu. */
export function formatWait(seconds: number | null): string {
  if (seconds === null) return 'một lát'
  if (seconds < 60) return `${seconds} giây`
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} phút`
  return `${Math.ceil(seconds / 3600)} giờ`
}
