import type { Seat } from '../venueLayout'
import type { MapRow } from './mapGeometry'

/** Page Up và Page Down đi một lần mấy hàng. */
const ROWS_PER_PAGE = 5

function nearest(seats: Seat[], to: Seat): Seat {
  const distance = (seat: Seat) => Math.hypot(seat.x - to.x, seat.z - to.z)
  return seats.reduce((best, seat) => (distance(seat) < distance(best) ? seat : best))
}

/**
 * Đang ở ghế `from` mà bấm phím thì tới ghế nào. Hết đường thì đứng yên. Trả về `null` nếu phím này
 * không dùng để đi. Lên là về phía sân khấu, đúng như trên hình.
 */
export function seatAfterKey(
  rows: MapRow[],
  from: Seat,
  { key, ctrlKey }: { key: string; ctrlKey: boolean },
): Seat | null {
  const rowIndex = rows.findIndex(({ seats }) => seats.includes(from))
  const row = rows[rowIndex]
  if (!row) return null
  const index = row.seats.indexOf(from)

  const inRow = (i: number) => row.seats[i] ?? from
  const inOtherRow = (offset: number) => {
    const target = Math.min(rows.length - 1, Math.max(0, rowIndex + offset))
    return target === rowIndex ? from : nearest(rows[target]!.seats, from)
  }
  switch (key) {
    case 'ArrowLeft':
      return inRow(index - 1)
    case 'ArrowRight':
      return inRow(index + 1)
    case 'ArrowUp':
      return inOtherRow(-1)
    case 'ArrowDown':
      return inOtherRow(1)
    case 'PageUp':
      return inOtherRow(-ROWS_PER_PAGE)
    case 'PageDown':
      return inOtherRow(ROWS_PER_PAGE)
    case 'Home':
      return ctrlKey ? rows[0]!.seats[0]! : row.seats[0]!
    case 'End':
      return ctrlKey ? rows.at(-1)!.seats.at(-1)! : row.seats.at(-1)!
    default:
      return null
  }
}
