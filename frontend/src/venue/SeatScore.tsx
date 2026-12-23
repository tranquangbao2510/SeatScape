import { useState } from 'react'
import { formatMoney } from '../format'
import { seatCode, seatName } from './seatSelection'
import { bandOf, distanceText, reasons, summarize } from './seatView'
import type { Seat } from './venueLayout'

/** Màn hình nhỏ hơn cỡ này (pixel) thì bảng gập lại lúc đầu, để không che mất phòng. */
const ROOMY_SCREEN = { width: 640, height: 600 }

type Props = {
  seat: Seat
  /** Đồng. Bỏ trống khi chỉ xem phòng. */
  price?: number
  /** Đang ngồi thử thì gập phần chi tiết, để thấy trọn màn hình. */
  isSeated: boolean
}

/** Điểm của một ghế và lý do. */
export function SeatScore({ seat, price, isSeated }: Props) {
  const [isRoomy] = useState(
    () => window.innerWidth >= ROOMY_SCREEN.width && window.innerHeight >= ROOMY_SCREEN.height,
  )
  const { view } = seat
  return (
    <section
      className="seat-score"
      aria-label={`Điểm ghế ${seatCode(seat)}`}
      // Cửa sổ thấp thì bảng có thanh cuộn, phải tới được bằng bàn phím.
      tabIndex={0}
    >
      <h2>
        {seatName(seat)}{' '}
        <span className="score-badge" style={{ borderColor: bandOf(view.score).color }}>
          {view.score} điểm
        </span>
      </h2>
      {price !== undefined && <p>Giá vé: {formatMoney(price)}</p>}
      <p>Lý do: {summarize(view)}.</p>
      <details key={String(isSeated)} open={isRoomy && !isSeated}>
        <summary>Chi tiết điểm</summary>
        <table>
          <tbody>
            {reasons(view).map(({ name, detail, score }) => (
              <tr key={name}>
                <th scope="row">
                  {name} <small>{detail}</small>
                </th>
                <td>{score}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>{distanceText(view)}Điểm được tính từ vị trí ghế, không phải do khán giả chấm.</p>
      </details>
    </section>
  )
}
