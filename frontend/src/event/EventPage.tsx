import { Link, useParams } from 'react-router'
import type { CameFrom } from '../cameFrom'
import { formatDay, formatMoney, formatTime } from '../format'
import { LoadFailed } from '../LoadFailed'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { fetchEvent, TYPE_NAMES, type SessionSummary } from './events'
import { Poster } from './Poster'
import { artOf } from './posters/art'

/** Còn ít hơn chừng này thì chữ đổi màu. */
const FEW_SEATS = 20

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
  const venues = [...new Set(sessions.map(({ venueName }) => venueName))]
  const cameFrom: CameFrom = { from: `/events/${event.value.id}`, isPrevious: true }
  return (
    <main>
      <div className="event-hero" style={{ backgroundColor: artOf(title).deep }}>
        <div className="event-intro">
          <Poster title={title} />
          <div>
            <h1>{title}</h1>
            <p>
              {TYPE_NAMES[type]}, {durationMinutes} phút
              {venues.length === 1 && `, ${venues[0]}`}
            </p>
            <p>{description}</p>
          </div>
        </div>
      </div>
      <div className="page event-times">
        <h2>Chọn suất</h2>
        {sessions.length === 0 && <p>Hiện không có suất nào mở bán.</p>}
        {groupByDay(sessions).map(([day, ofDay]) => (
          <section key={day}>
            <h3>{day}</h3>
            <ul className="session-list">
              {ofDay.map((session) => (
                <SessionItem
                  key={session.id}
                  session={session}
                  cameFrom={cameFrom}
                  // Suất nào cũng ở một chỗ thì đã nói ở đầu trang rồi.
                  showsVenue={venues.length > 1}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  )
}

type ItemProps = { session: SessionSummary; cameFrom: CameFrom; showsVenue: boolean }

function SessionItem({ session, cameFrom, showsVenue }: ItemProps) {
  const { id, startsAt, venueName, minPrice, availableSeats } = session
  const isFull = availableSeats === 0
  return (
    <li>
      {/* Hết ghế vẫn bấm vào được: có thể chính mình đang giữ những ghế cuối cùng. */}
      <Link to={`/sessions/${id}`} state={cameFrom} className={isFull ? 'is-full' : undefined}>
        <strong>{formatTime(startsAt)}</strong>
        {showsVenue && <span>{venueName}</span>}
        <span>Từ {formatMoney(minPrice)}</span>
        {isFull ? (
          <span>Hết ghế</span>
        ) : (
          <span className={availableSeats < FEW_SEATS ? 'is-few' : undefined}>
            còn {availableSeats.toLocaleString('vi-VN')} ghế
          </span>
        )}
      </Link>
    </li>
  )
}
