import { useState } from 'react'
import { formatMoney } from '../format'
import { seatCode, seatName } from './seatSelection'
import { bandOf, distanceText, reasons, summarize } from './seatView'
import type { Seat } from './venueLayout'

/**
 * Màn hình có cột bên trái cho bảng điểm. Không có thì bảng nằm đè lên phòng, nên phải gập lại lúc
 * đầu. Giữ khớp với kiểu trang cho điện thoại ở styles/venue.css.
 */
function hasSideColumn(): boolean {
  const { innerWidth: width, innerHeight: height } = window
  return height > 600 && width > (width > height ? 640 : 900)
}

type Props = {
  seat: Seat
  /** Đồng. Bỏ trống khi chỉ xem phòng. */
  price?: number
  /** Đang ngồi thử thì gập phần chi tiết, để thấy trọn màn hình. */
  isSeated: boolean
}

const upperFirst = (text: string) => text.charAt(0).toLocaleUpperCase('vi-VN') + text.slice(1)

/** Điểm của một ghế và lý do. */
export function SeatScore({ seat, price, isSeated }: Props) {
  const [isRoomy] = useState(hasSideColumn)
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
      <p>{upperFirst(summarize(view))}.</p>
      <details key={String(isSeated)} open={isRoomy && !isSeated}>
        <summary>Chi tiết điểm</summary>
        <table>
          <tbody>
            {reasons(view).map(({ name, words, measure, score }) => (
              <tr key={name}>
                <th scope="row">
                  {name} <small>{measure ? `${words}, ${measure}` : words}</small>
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
