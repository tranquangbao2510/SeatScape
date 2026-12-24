import { Link } from 'react-router'
import type { CameFrom } from '../cameFrom'
import { groupByDay } from '../event/events'
import { formatTime } from '../format'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { fetchSessionsAtDoor } from './checkIns'

const CAME_FROM: CameFrom = { from: '/admin/check-in', isPrevious: true }

/** Chọn suất đang đứng cửa. Phải chọn trước thì mới biết vé nào là của suất khác. */
export function CheckInListPage() {
  const [sessions, retry] = useLoaded(fetchSessionsAtDoor, null)
  usePageTitle('Soát vé')

  if (sessions.kind === 'loading') return <Loading />
  if (sessions.kind === 'failed') {
    return <LoadFailed what="các suất" error={sessions.error} onRetry={retry} />
  }
  return (
    <main className="page event-times">
      <h1>Soát vé ở suất nào?</h1>
      {sessions.value.length === 0 && <p>Không có suất nào sắp diễn.</p>}
      {groupByDay(sessions.value).map(([day, ofDay]) => (
        <section key={day}>
          <h2>{day}</h2>
          <ul className="session-list">
            {ofDay.map(({ id, title, venueName, startsAt, soldSeats }) => (
              <li key={id}>
                <Link to={`/admin/check-in/${id}`} state={CAME_FROM}>
                  <strong>{formatTime(startsAt)}</strong>
                  <span>{title}</span>
                  <span>{venueName}</span>
                  {soldSeats > 0 && <span>Đã bán {soldSeats} vé</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  )
}
