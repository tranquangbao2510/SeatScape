import { useEffect, useRef } from 'react'
import { seatCode, seatName } from './seatSelection'
import type { Seat } from './venueLayout'

type Props = {
  seats: Seat[]
  viewedSeatId: number | null
  /** Bỏ trống khi máy không vẽ được 3D, vì khi đó không ngồi thử được. */
  onView?: (seat: Seat) => void
  onRemove: (seat: Seat) => void
}

export function SelectedSeats({ seats, viewedSeatId, onView, onRemove }: Props) {
  const listRef = useRef<HTMLUListElement>(null)
  const countRef = useRef(seats.length)
  // Màn hình hẹp thì dải này phải cuộn ngang, ghế vừa chọn nằm khuất ở cuối.
  useEffect(() => {
    const isOneMore = seats.length === countRef.current + 1
    countRef.current = seats.length
    if (isOneMore)
      listRef.current?.lastElementChild?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [seats.length])

  if (seats.length === 0) return null

  return (
    <ul ref={listRef} className="selected-seats" aria-label="Ghế đang chọn">
      {seats.map((seat) => {
        const name = seatName(seat)
        return (
          <li key={seat.id}>
            {onView ? (
              <button
                type="button"
                data-view={seat.id}
                aria-label={`Xem từ: ${name}`}
                aria-pressed={seat.id === viewedSeatId}
                onClick={() => onView(seat)}
              >
                Xem từ {seatCode(seat)}
              </button>
            ) : (
              <span>{seatCode(seat)}</span>
            )}
            <button
              type="button"
              data-remove={seat.id}
              aria-label={`Bỏ chọn: ${name}`}
              onClick={() => onRemove(seat)}
            >
              ×
            </button>
          </li>
        )
      })}
    </ul>
  )
}
