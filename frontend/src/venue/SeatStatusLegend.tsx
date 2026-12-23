import { SELECTED_SEAT, TAKEN_SEATS } from './takenSeats'

type Props = {
  /** Màu ghế trống. Bỏ trống khi ghế đang tô theo giá hay điểm nên có nhiều màu. */
  freeColor?: string
  /** Chỉ xem phòng thì không có ghế nào đang giữ hay đã bán. */
  isOnSale: boolean
}

export function SeatStatusLegend({ freeColor, isOnSale }: Props) {
  const marks = [
    { label: 'còn trống', color: freeColor ?? 'none', mark: undefined },
    SELECTED_SEAT,
    ...(isOnSale ? Object.values(TAKEN_SEATS) : []),
  ]
  return (
    <ul className="seat-legend status-legend" aria-label="Ký hiệu ghế">
      {marks.map(({ label, color, mark }) => (
        <li key={label}>
          <svg
            aria-hidden="true"
            viewBox="-0.25 -0.25 0.5 0.5"
            className={mark ? undefined : 'is-free'}
            style={{ background: color }}
          >
            {mark && (
              <path
                className={mark === SELECTED_SEAT.mark ? 'selected-mark' : 'taken-mark'}
                d={mark}
              />
            )}
          </svg>
          {label}
        </li>
      ))}
    </ul>
  )
}
