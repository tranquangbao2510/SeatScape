import { useId } from 'react'
import { compareRows, verdict, type Pair } from './compareSeats'
import { seatCode, seatName } from './seatSelection'
import { SeatSpot } from './SeatSpot'
import { summarize } from './seatView'
import type { SplitFrames } from './scene/SplitView'
import type { Seat, VenueLayout } from './venueLayout'

type Props = SplitFrames & {
  layout: VenueLayout
  seats: Pair<Seat>
  /** Mọi ghế đang chọn. Hơn hai ghế thì đổi được ghế ở từng bên. */
  choices: readonly Seat[]
  /** Đồng. Bỏ trống khi chỉ xem phòng. */
  prices?: Pair<number>
  /** Không vẽ được thì thay góc nhìn bằng sơ đồ chỉ chỗ ghế. */
  canDraw3D: boolean
  onChange: (seats: Pair<Seat>) => void
}

const SIDES = [
  { side: 0, label: 'Ghế bên trái' },
  { side: 1, label: 'Ghế bên phải' },
] as const

/** Góc nhìn, giá và điểm của hai ghế bất kỳ, đặt trên cùng một màn hình. */
export function SeatComparison({
  layout,
  seats,
  choices,
  prices,
  canDraw3D,
  leftFrameRef,
  rightFrameRef,
  onChange,
}: Props) {
  const id = useId()
  return (
    <section className="compare" aria-label="So sánh góc nhìn">
      {SIDES.map(({ side, label }) => {
        const seat = seats[side]
        const other = seats[side === 0 ? 1 : 0]
        const change = (id: number) => {
          const next = choices.find((choice) => choice.id === id)!
          onChange(side === 0 ? [next, other] : [other, next])
        }
        return (
          <div key={side} className="compare-seat">
            <div
              ref={side === 0 ? leftFrameRef : rightFrameRef}
              className="compare-view"
              role="img"
              aria-label={`${canDraw3D ? 'Góc nhìn' : 'Vị trí'} ghế ${seatName(seat)}: ${summarize(seat.view)}`}
            >
              {!canDraw3D && <SeatSpot layout={layout} seat={seat} />}
            </div>
            <h2>
              {choices.length > 2 ? (
                <select
                  aria-label={label}
                  value={seat.id}
                  onChange={(event) => change(Number(event.target.value))}
                >
                  {choices
                    .filter((choice) => choice.id !== other.id)
                    .map((choice) => (
                      <option key={choice.id} value={choice.id}>
                        {seatCode(choice)}
                      </option>
                    ))}
                </select>
              ) : (
                <span>{seatCode(seat)}</span>
              )}
            </h2>
          </div>
        )
      })}
      {/* Cửa sổ thấp thì phần này có thanh cuộn, phải tới được bằng bàn phím. */}
      <div className="compare-facts" tabIndex={0} role="group" aria-label="Bảng so sánh">
        <p aria-live="polite">{verdict(seats, prices)}</p>
        <table>
          <colgroup>
            <col />
            <col className="compare-names" />
            <col />
          </colgroup>
          <thead className="visually-hidden">
            <tr>
              <th id={`${id}-seat-0`} scope="col">
                {seatCode(seats[0])}
              </th>
              <td />
              <th id={`${id}-seat-1`} scope="col">
                {seatCode(seats[1])}
              </th>
            </tr>
          </thead>
          <tbody>
            {compareRows(seats, prices).map(
              ({ name, cells, better, betterLabel = 'tốt hơn' }, row) => {
                // Tên dòng nằm ở giữa. Không ghi `headers` thì trình đọc màn hình bỏ sót nó ở cột trái.
                const cell = (side: 0 | 1) => (
                  <td
                    headers={`${id}-seat-${side} ${id}-row-${row}`}
                    className={better === side ? 'is-better' : undefined}
                  >
                    {cells[side].words}
                    {cells[side].measure && <small> {cells[side].measure}</small>}
                    {better === side && <span className="visually-hidden"> ({betterLabel})</span>}
                  </td>
                )
                return (
                  <tr key={name}>
                    {cell(0)}
                    <th id={`${id}-row-${row}`} scope="row">
                      {name}
                    </th>
                    {cell(1)}
                  </tr>
                )
              },
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
