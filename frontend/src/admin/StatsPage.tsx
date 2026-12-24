import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAccount } from '../account/account'
import { ApiError } from '../api'
import { formatMoney, formatTime, formatWhen } from '../format'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { DailyRevenue } from './DailyRevenue'
import { SalesTable } from './SalesTable'
import {
  byEvent,
  byFill,
  downloadStats,
  fetchStats,
  formatFill,
  sumSales,
  type Refunds,
  type SalesStats,
} from './stats'

const loadStats = async (query: string, signal: AbortSignal) => ({
  query,
  stats: await fetchStats(query, signal),
  loadedAt: new Date().toISOString(),
})

/** Bán được bao nhiêu, ở suất nào và khu nào. Đang lọc gì thì nằm trên địa chỉ trang. */
export function StatsPage() {
  const [params, setParams] = useSearchParams()
  const query = params.toString()
  const [data, reload] = useLoaded(loadStats, query)
  const { setAccount } = useAccount()
  const [download, setDownload] = useState<'idle' | 'running' | 'failed'>('idle')
  usePageTitle('Thống kê bán vé')

  // Đổi bộ lọc thì số cũ vẫn đứng đó, mờ đi, cho tới khi có số mới. Trang không giật.
  const [shown, setShown] = useState<Awaited<ReturnType<typeof loadStats>> | null>(null)
  if (data.kind === 'loaded' && data.value !== shown) setShown(data.value)

  if (data.kind === 'failed') {
    return <LoadFailed what="thống kê" error={data.error} onRetry={reload} />
  }
  if (!shown) return <Loading />

  const { stats, loadedAt } = shown
  const isLoading = data.kind === 'loading'
  const eventId = params.get('eventId') ?? ''
  const filter = (name: string, value: string) =>
    setParams((old) => {
      const next = new URLSearchParams(old)
      if (value) next.set(name, value)
      else next.delete(name)
      return next
    })

  async function saveExcel() {
    setDownload('running')
    try {
      await downloadStats(query)
      setDownload('idle')
    } catch (error) {
      setDownload('failed')
      if (error instanceof ApiError && error.status === 401) setAccount(null)
    }
  }

  return (
    <main className="page">
      <p>
        <Link to="/admin">Quản trị</Link>
      </p>
      <h1>Thống kê bán vé</h1>
      <div className="stats-filter">
        <label>
          Sự kiện
          <select value={eventId} onChange={(e) => filter('eventId', e.target.value)}>
            <option value="">Tất cả</option>
            {stats.events.map(({ id, title }) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Suất diễn
          <select value={params.get('when') ?? ''} onChange={(e) => filter('when', e.target.value)}>
            <option value="">Tất cả</option>
            <option value="UPCOMING">Sắp diễn</option>
            <option value="PAST">Đã diễn</option>
          </select>
        </label>
        <button type="button" onClick={reload} disabled={isLoading}>
          Cập nhật
        </button>
        <button type="button" onClick={() => void saveExcel()} disabled={download === 'running'}>
          {download === 'running' ? 'Đang tạo file…' : 'Tải Excel'}
        </button>
        <span role="status">Số liệu lúc {formatTime(loadedAt)}</span>
      </div>
      {download === 'failed' && <p role="alert">Chưa tải được file Excel. Hãy thử lại.</p>}
      <div className={isLoading ? 'stats is-stale' : 'stats'} aria-busy={isLoading}>
        <Results stats={stats} isOneEvent={new URLSearchParams(shown.query).has('eventId')} />
      </div>
    </main>
  )
}

function Results({ stats, isOneEvent }: { stats: SalesStats; isOneEvent: boolean }) {
  const [params] = useSearchParams()
  const { sessions, sections, days, refunds } = stats
  if (sessions.length === 0) {
    return (
      <>
        <p>Không có suất nào như vậy.</p>
        {refunds.tickets > 0 && (
          <dl className="stats-totals">
            <RefundTotal refunds={refunds} />
          </dl>
        )}
      </>
    )
  }

  const total = sumSales(sessions)
  const linkTo = (eventId: number) => {
    const next = new URLSearchParams(params)
    next.set('eventId', String(eventId))
    return `?${next}`
  }
  return (
    <>
      <dl className="stats-totals">
        <div className="is-main">
          <dt>Doanh thu</dt>
          <dd>{formatMoney(total.revenue)}</dd>
        </div>
        <div>
          <dt>Vé đã bán</dt>
          <dd>{total.sold.toLocaleString('vi-VN')}</dd>
        </div>
        <div>
          <dt>Lấp đầy</dt>
          <dd>{formatFill(total)}</dd>
          <dd className="stats-note">
            trên {total.seats.toLocaleString('vi-VN')} ghế của {sessions.length} suất
          </dd>
        </div>
        {total.sold > 0 && (
          <div>
            <dt>Trung bình một vé</dt>
            <dd>{formatMoney(Math.round(total.revenue / total.sold))}</dd>
          </div>
        )}
        {refunds.tickets > 0 && <RefundTotal refunds={refunds} />}
      </dl>

      <h2 id="stats-sections">Khu bán chạy</h2>
      <SalesTable
        labelledBy="stats-sections"
        what="Khu"
        rows={byFill(sections).map(({ venueName, section, ...sales }) => {
          // Phòng chỉ có một khu thì khu đó không có tên.
          const isWhole = sections.filter((it) => it.venueName === venueName).length === 1
          return {
            ...sales,
            key: `${venueName}/${section}`,
            name: isWhole ? 'Cả phòng' : section,
            note: venueName,
          }
        })}
      />

      <h2>Doanh thu theo ngày mua</h2>
      <DailyRevenue days={days} />

      <h2 id="stats-parts">{isOneEvent ? 'Từng suất diễn' : 'Từng sự kiện'}</h2>
      <SalesTable
        labelledBy="stats-parts"
        what={isOneEvent ? 'Suất' : 'Sự kiện'}
        rows={
          isOneEvent
            ? sessions.map(({ id, startsAt, venueName, seats, sold, revenue }) => ({
                key: id,
                name: formatWhen(startsAt),
                note: venueName,
                seats,
                sold,
                revenue,
              }))
            : byEvent(sessions).map(({ id, title, sessionCount, ...sales }) => ({
                ...sales,
                key: id,
                name: title,
                to: linkTo(id),
                note: `${sessionCount} suất`,
              }))
        }
      />
    </>
  )
}

function RefundTotal({ refunds: { tickets, amount } }: { refunds: Refunds }) {
  return (
    <div>
      <dt>Đã hoàn (mô phỏng)</dt>
      <dd>{formatMoney(amount)}</dd>
      <dd className="stats-note">{tickets.toLocaleString('vi-VN')} vé bị huỷ, không tính ở trên</dd>
    </div>
  )
}
