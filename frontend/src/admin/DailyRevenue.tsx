import { useState } from 'react'
import { formatMoney } from '../format'
import { axisTop, formatDate, formatShortDate, formatShortMoney, type DaySales } from './stats'

/** Cứ chừng này cột mới ghi một ngày, để chữ không đè lên nhau. */
const DAYS_PER_LABEL = 7

/** Mỗi ngày một cột. Trình đọc màn hình và bàn phím dùng bảng ở bên dưới, có đủ từng ngày. */
export function DailyRevenue({ days }: { days: DaySales[] }) {
  const [pointed, setPointed] = useState<string | null>(null)
  const best = days.reduce((a, b) => (b.revenue > a.revenue ? b : a))
  if (best.revenue === 0) {
    const free = days.reduce((total, { sold }) => total + sold, 0)
    return (
      <p>
        {free > 0
          ? `Chỉ có ${free.toLocaleString('vi-VN')} vé miễn phí trong ${days.length} ngày gần nhất.`
          : `Không bán được vé nào trong ${days.length} ngày gần nhất.`}
      </p>
    )
  }

  const top = axisTop(best.revenue)
  const shown = days.find(({ date }) => date === pointed)
  const { date, sold, revenue } = shown ?? best
  return (
    <>
      <p className="day-readout">
        {!shown && 'Cao nhất: '}
        {formatDate(date)}, <strong>{formatMoney(revenue)}</strong>, {sold} vé
      </p>
      <div className="day-chart" aria-hidden="true">
        <div className="day-axis">
          {[top, top / 2, 0].map((value) => (
            <span key={value}>{formatShortMoney(value)}</span>
          ))}
        </div>
        <div
          className="day-bars"
          // Nhấc ngón tay lên cũng là rời khỏi biểu đồ, lúc đó phải để số lại cho người ta đọc.
          onPointerLeave={({ pointerType }) => {
            if (pointerType !== 'touch') setPointed(null)
          }}
        >
          {days.map((day, i) => (
            <div
              key={day.date}
              className={day.date === shown?.date ? 'day-slot is-pointed' : 'day-slot'}
              onPointerEnter={() => setPointed(day.date)}
            >
              <div className="day-bar" style={{ height: `${(day.revenue / top) * 100}%` }} />
              {(days.length - 1 - i) % DAYS_PER_LABEL === 0 && (
                <span className="day-label">{formatShortDate(day.date)}</span>
              )}
            </div>
          ))}
        </div>
      </div>
      <details className="day-table">
        <summary>Xem số của từng ngày</summary>
        <div className="table-scroller" role="region" aria-label="Doanh thu từng ngày" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">Ngày mua</th>
                <th scope="col">Vé</th>
                <th scope="col">Doanh thu</th>
              </tr>
            </thead>
            <tbody>
              {days.toReversed().map((day) => (
                <tr key={day.date}>
                  <th scope="row">{formatDate(day.date)}</th>
                  <td>{day.sold}</td>
                  <td>{formatMoney(day.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}
