import { Link } from 'react-router'
import { formatDay, formatMoney, formatTime } from '../format'
import { LoadFailed } from '../LoadFailed'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { fetchEvents, TYPE_NAMES, type EventSummary } from './events'
import { Poster } from './Poster'

export function EventListPage() {
  const [events, retry] = useLoaded(fetchEvents, null)
  usePageTitle(undefined)

  if (events.kind === 'loading') return <main className="notice">Đang tải sự kiện…</main>
  if (events.kind === 'failed') {
    return <LoadFailed what="danh sách sự kiện" error={events.error} onRetry={retry} />
  }
  return (
    <main className="page">
      <h1>Đang mở bán</h1>
      {events.value.length === 0 ? (
        <p>Chưa có sự kiện nào. Hãy quay lại sau.</p>
      ) : (
        <ul className="event-list">
          {events.value.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </ul>
      )}
    </main>
  )
}

function EventCard({ event }: { event: EventSummary }) {
  return (
    <li className="event-card">
      <Poster eventId={event.id} title={event.title} />
      <h2>
        <Link to={`/events/${event.id}`}>{event.title}</Link>
      </h2>
      <p>
        {TYPE_NAMES[event.type]}, {event.durationMinutes} phút
      </p>
      <p>
        Suất gần nhất: {formatTime(event.nextStartsAt)}, {formatDay(event.nextStartsAt)}
      </p>
      <p>Giá từ {formatMoney(event.minPrice)}</p>
    </li>
  )
}
