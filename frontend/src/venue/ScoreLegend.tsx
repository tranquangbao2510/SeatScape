import { SCORE_BANDS } from './seatView'

export function ScoreLegend() {
  return (
    <ul className="score-legend" aria-label="Màu theo điểm ghế">
      {SCORE_BANDS.map(({ min, label, color }) => (
        <li key={min}>
          <span aria-hidden="true" style={{ background: color }} />
          {label}
        </li>
      ))}
    </ul>
  )
}
