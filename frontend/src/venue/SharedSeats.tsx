import { seatCode, seatName } from './seatSelection'
import { TAKEN_SEATS, type TakenStatus } from './takenSeats'
import type { Seat } from './venueLayout'

type Props = {
  /** Các ghế trong link mà mình chưa chọn. */
  seats: readonly Seat[]
  taken?: ReadonlyMap<number, TakenStatus>
  viewedSeatId: number | null
  /** Bỏ trống khi máy không vẽ được 3D. */
  onView?: (seat: Seat) => void
  /** Bỏ trống khi không còn ghế nào chọn được. */
  onPick?: () => void
  freeCount: number
}

/**
 * Ghế bạn bè gửi. Không tự chọn giùm: ghế thường đang do chính người gửi giữ, và người mở link hay
 * muốn chọn ghế bên cạnh hơn.
 */
export function SharedSeats({ seats, taken, viewedSeatId, onView, onPick, freeCount }: Props) {
  return (
    <div className="shared-seats" role="group" aria-label="Ghế bạn bè gửi">
      <span aria-hidden="true">Bạn bè gửi</span>
      {/* Đứng trước các ghế, vì trên điện thoại phần sau của dải này nằm khuất. */}
      {onPick && (
        <button type="button" onClick={onPick}>
          Chọn {freeCount} ghế
        </button>
      )}
      <ul>
        {seats.map((seat) => {
          const status = taken?.get(seat.id)
          const note = status && <small>{TAKEN_SEATS[status].label}</small>
          const label = status ? `, ${TAKEN_SEATS[status].label}` : ''
          return (
            <li key={seat.id}>
              {onView ? (
                <button
                  type="button"
                  data-view={seat.id}
                  aria-label={`Xem từ: ${seatName(seat)}${label}`}
                  aria-pressed={seat.id === viewedSeatId}
                  onClick={() => onView(seat)}
                >
                  Xem từ {seatCode(seat)} {note}
                </button>
              ) : (
                <span>
                  {seatCode(seat)} {note}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
