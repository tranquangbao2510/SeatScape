import { TAKEN_SEATS } from './takenSeats'

export function SeatStatusLegend() {
  return (
    <ul className="seat-legend" aria-label="Ghế không chọn được">
      {Object.values(TAKEN_SEATS).map(({ label, color, mark }) => (
        <li key={label}>
          <svg aria-hidden="true" viewBox="-0.25 -0.25 0.5 0.5" style={{ background: color }}>
            <path className="taken-mark" d={mark} />
          </svg>
          {label}
        </li>
      ))}
    </ul>
  )
}
