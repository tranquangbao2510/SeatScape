import { Link } from 'react-router'
import { formatShortDay } from '../format'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { fetchEventRows } from './programme'

/** Mọi sự kiện, kể cả sự kiện chưa có suất nào nên khách chưa thấy. */
export function EventsPage() {
  const [events, retry] = useLoaded(fetchEventRows, null)
  usePageTitle('Sự kiện và suất diễn')

  if (events.kind === 'loading') return <Loading />
  if (events.kind === 'failed') {
    return <LoadFailed what="danh sách sự kiện" error={events.error} onRetry={retry} />
  }
  return (
    <main className="page">
      <p>
        <Link to="/admin">Quản trị</Link>
      </p>
      <h1>Sự kiện và suất diễn</h1>
      <p>
        <Link to="/admin/events/new" className="button">
          Tạo sự kiện
        </Link>
      </p>
      <ul className="link-rows">
        {events.value.map(({ id, title, upcomingSessions, nextStartsAt }) => (
          <li key={id}>
            <Link to={`/admin/events/${id}`}>
              <strong>{title}</strong>
              <span>
                {nextStartsAt === null
                  ? 'Không có suất nào'
                  : `${upcomingSessions} suất, từ ${formatShortDay(nextStartsAt)}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
