import type { Seat } from './venueLayout'

type SeatLabel = Pick<Seat, 'section' | 'row' | 'number'>

/** Dùng khi chỉ xem phòng. Lúc bán vé thì backend cho biết được giữ mấy ghế. */
export const MAX_SELECTED_SEATS = 8

/** Đang chọn thì bỏ, chưa chọn thì thêm. Đã đủ số ghế thì trả về chính mảng cũ. */
export function toggleSeat(
  selected: readonly number[],
  seatId: number,
  max = MAX_SELECTED_SEATS,
): readonly number[] {
  if (selected.includes(seatId)) return selected.filter((id) => id !== seatId)
  if (selected.length >= max) return selected
  return [...selected, seatId]
}

/** Backend dùng mã này cho phòng chỉ có một khu, khi đó không cần nói ghế ở khu nào. */
const ONLY_SECTION = 'MAIN'

/** Ví dụ "Tầng 1", hoặc "Cả phòng" khi phòng chỉ có một khu. */
export const sectionName = (section: string) => (section === ONLY_SECTION ? 'Cả phòng' : section)

/** Ví dụ "C7", hoặc "Tầng 1 C7" khi phòng có nhiều khu. */
export function seatCode({ section, row, number }: SeatLabel): string {
  return section === ONLY_SECTION ? `${row}${number}` : `${section} ${row}${number}`
}

/** Ví dụ "Hàng C", hoặc "Tầng 1, hàng C". */
export const rowName = ({ section, row }: Pick<Seat, 'section' | 'row'>) =>
  section === ONLY_SECTION ? `Hàng ${row}` : `${section}, hàng ${row}`

/** Ví dụ "Hàng C, ghế 7", hoặc "Tầng 1, hàng C, ghế 7". */
export const seatName = (seat: Seat) => `${rowName(seat)}, ghế ${seat.number}`
