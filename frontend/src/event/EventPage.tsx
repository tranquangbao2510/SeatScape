import { Link, useParams } from 'react-router'
import { formatDay, formatMoney, formatTime } from '../format'
import { LoadFailed } from '../LoadFailed'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { fetchEvent, TYPE_NAMES, type SessionSummary } from './events'
import { Poster } from './Poster'

/** Các suất backend trả về đã theo thứ tự thời gian, nên các ngày cũng vậy. */
function groupByDay(sessions: SessionSummary[]): [string, SessionSummary[]][] {
  const days = new Map<string, SessionSummary[]>()
  for (const session of sessions) {
    const day = formatDay(session.startsAt)
    days.set(day, [...(days.get(day) ?? []), session])
  }
  return [...days]
}

export function EventPage() {
  const { id } = useParams<'id'>()
  const [event, retry] = useLoaded(fetchEvent, id!)
  usePageTitle(event.kind === 'loaded' ? event.value.title : undefined)

  if (event.kind === 'loading') return <main className="notice">Đang tải sự kiện…</main>
  if (event.kind === 'failed') {
    return <LoadFailed what="sự kiện" error={event.error} onRetry={retry} />
  }
  const { title, type, description, durationMinutes, sessions } = event.value
  return (
    <main className="page">
      <div className="event-intro">
        <Poster eventId={event.value.id} title={title} />
        <div>
          <h1>{title}</h1>
          <p>
            {TYPE_NAMES[type]}, {durationMinutes} phút
          </p>
          <p>{description}</p>
        </div>
      </div>
      <h2>Chọn suất</h2>
      {sessions.length === 0 && <p>Hiện không có suất nào mở bán.</p>}
      {groupByDay(sessions).map(([day, ofDay]) => (
        <section key={day}>
          <h3>{day}</h3>
          <ul className="session-list">
            {ofDay.map((session) => (
              <li key={session.id}>
                <Link to={`/sessions/${session.id}`}>
                  <strong>{formatTime(session.startsAt)}</strong>
                  <span>{session.venueName}</span>
                  <span>
                    Từ {formatMoney(session.minPrice)}, còn{' '}
                    {session.availableSeats.toLocaleString('vi-VN')} ghế
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  )
}
