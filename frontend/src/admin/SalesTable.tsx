import type { ReactNode } from 'react'
import { formatMoney } from '../format'
import { formatFill, type Sales } from './stats'

export type SalesRow = Sales & {
  key: string | number
  name: ReactNode
  /** Dòng nhỏ dưới tên, ví dụ tên phòng. */
  note: string
}

type Props = {
  /** `id` của tiêu đề đứng trên bảng. */
  labelledBy: string
  /** Mỗi dòng là gì, ví dụ "Khu". */
  what: string
  rows: SalesRow[]
}

/** Bảng có thanh lấp đầy ở từng dòng, để lướt mắt là thấy dòng nào bán tốt. */
export function SalesTable({ labelledBy, what, rows }: Props) {
  return (
    <div className="table-scroller" role="region" aria-labelledby={labelledBy} tabIndex={0}>
      <table className="sales-table">
        <thead>
          <tr>
            <th scope="col">{what}</th>
            <th scope="col">Lấp đầy</th>
            <th scope="col">Vé đã bán</th>
            <th scope="col">Doanh thu</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, name, note, ...sales }) => (
            <tr key={key}>
              <th scope="row">
                {name}
                <small>{note}</small>
              </th>
              <td>
                <div className="fill">
                  <span className="fill-track" aria-hidden="true">
                    <span style={{ width: `${(sales.sold / Math.max(1, sales.seats)) * 100}%` }} />
                  </span>
                  <span className="fill-text">{formatFill(sales)}</span>
                </div>
              </td>
              <td>
                {sales.sold.toLocaleString('vi-VN')} / {sales.seats.toLocaleString('vi-VN')}
              </td>
              <td>{formatMoney(sales.revenue)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
