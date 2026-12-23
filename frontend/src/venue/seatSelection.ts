import type { Seat } from './venueLayout'

export const MAX_SELECTED_SEATS = 8

/** Đang chọn thì bỏ, chưa chọn thì thêm. Đã đủ số ghế thì trả về chính mảng cũ. */
export function toggleSeat(selected: readonly number[], seatId: number): readonly number[] {
  if (selected.includes(seatId)) return selected.filter((id) => id !== seatId)
  if (selected.length >= MAX_SELECTED_SEATS) return selected
  return [...selected, seatId]
}

/** Backend dùng mã này cho phòng chỉ có một khu, khi đó không cần nói ghế ở khu nào. */
const ONLY_SECTION = 'MAIN'

/** Ví dụ "C7", hoặc "Tầng 1 C7" khi phòng có nhiều khu. */
export function seatCode({ section, row, number }: Seat): string {
  return section === ONLY_SECTION ? `${row}${number}` : `${section} ${row}${number}`
}

/** Ví dụ "Hàng C, ghế 7", hoặc "Tầng 1, hàng C, ghế 7". */
export function seatName({ section, row, number }: Seat): string {
  return section === ONLY_SECTION
    ? `Hàng ${row}, ghế ${number}`
    : `${section}, hàng ${row}, ghế ${number}`
}
