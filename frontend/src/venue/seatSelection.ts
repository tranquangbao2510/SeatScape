import type { Seat } from './venueLayout'

export const MAX_SELECTED_SEATS = 8

/** Đang chọn thì bỏ, chưa chọn thì thêm. Đã đủ số ghế thì trả về chính mảng cũ. */
export function toggleSeat(selected: readonly number[], seatId: number): readonly number[] {
  if (selected.includes(seatId)) return selected.filter((id) => id !== seatId)
  if (selected.length >= MAX_SELECTED_SEATS) return selected
  return [...selected, seatId]
}

export function seatCode(seat: Seat): string {
  return `${seat.row}${seat.number}`
}

export function seatName(seat: Seat): string {
  return `Hàng ${seat.row}, ghế ${seat.number}`
}
