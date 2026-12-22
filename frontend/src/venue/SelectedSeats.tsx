import { seatCode } from './seatSelection'
import type { Seat } from './venueLayout'

type Props = {
  seats: Seat[]
  viewedSeatId: number | null
  onView: (seat: Seat) => void
  onRemove: (seat: Seat) => void
}

export function SelectedSeats({ seats, viewedSeatId, onView, onRemove }: Props) {
  if (seats.length === 0) return null

  return (
    <ul className="selected-seats" aria-label="Ghế đang chọn">
      {seats.map((seat) => {
        const name = `hàng ${seat.row}, ghế ${seat.number}`
        return (
          <li key={seat.id}>
            <button
              type="button"
              aria-label={`Xem từ ${name}`}
              aria-pressed={seat.id === viewedSeatId}
              onClick={() => onView(seat)}
            >
              Xem từ {seatCode(seat)}
            </button>
            <button type="button" aria-label={`Bỏ chọn ${name}`} onClick={() => onRemove(seat)}>
              ×
            </button>
          </li>
        )
      })}
    </ul>
  )
}
