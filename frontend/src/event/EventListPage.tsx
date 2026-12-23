import { Link } from 'react-router'
import { formatMoney, formatShortDay, formatTime } from '../format'
import { LoadFailed } from '../LoadFailed'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { fetchEvents, TYPE_NAMES, type EventSummary } from './events'
import { Poster } from './Poster'
import { SeatPreview } from './SeatPreview'

export function EventListPage() {
  const [events, retry] = useLoaded(fetchEvents, null)
  usePageTitle(undefined)

  if (events.kind === 'loading') return <main className="notice">Đang tải sự kiện…</main>
  if (events.kind === 'failed') {
    return <LoadFailed what="danh sách sự kiện" error={events.error} onRetry={retry} />
  }
  return (
    <main>
      <SeatPreview />
      <section className="page home-events" aria-labelledby="on-sale">
        <h2 id="on-sale">Đang mở bán</h2>
        {events.value.length === 0 ? (
          <p>Chưa có sự kiện nào. Hãy quay lại sau.</p>
        ) : (
          <ul className="event-list">
            {events.value.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}

function EventCard({ event }: { event: EventSummary }) {
  return (
    <li className="event-card">
      <Poster title={event.title} />
      <div>
        <h3>
          <Link to={`/events/${event.id}`}>{event.title}</Link>
        </h3>
        <p>
          {TYPE_NAMES[event.type]}, {event.durationMinutes} phút
        </p>
        <p>
          Gần nhất: {formatTime(event.nextStartsAt)}, {formatShortDay(event.nextStartsAt)}
        </p>
        <p className="event-price">Từ {formatMoney(event.minPrice)}</p>
      </div>
    </li>
  )
}
