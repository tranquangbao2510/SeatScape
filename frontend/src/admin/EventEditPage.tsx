import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { formatOpening, formatPriceRange, formatTime } from '../format'
import { groupByDay } from '../event/events'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { EventForm } from './EventForm'
import { fetchManagedEvent, saveEvent, type ManagedEvent } from './programme'

/** Kèm theo khi vừa thêm, sửa hay xoá suất xong và quay về đây. */
export type JustDone = { done: string }

/** Các suất sắp diễn của một sự kiện, và thông tin của sự kiện đó. */
export function EventEditPage() {
  const { id } = useParams<'id'>()
  const [event, retry] = useLoaded(fetchManagedEvent, id!)

  if (event.kind === 'loading') return <Loading />
  if (event.kind === 'failed') {
    return <LoadFailed what="sự kiện" error={event.error} onRetry={retry} />
  }
  return <EventEditor key={event.value.id} event={event.value} />
}

function EventEditor({ event }: { event: ManagedEvent }) {
  const { id, sessions } = event
  const [title, setTitle] = useState(event.title)
  const justDone = useLocation().state as JustDone | null
  usePageTitle(title)
  const venues = new Set(sessions.map(({ venueName }) => venueName))

  return (
    <main className="page event-editor">
      <p>
        <Link to="/admin/events">Sự kiện và suất diễn</Link>
      </p>
      <h1>{title}</h1>
      {justDone && <p role="status">{justDone.done}</p>}

      <h2>Suất sắp diễn</h2>
      {sessions.length === 0 && <p>Chưa có suất nào, nên khách chưa thấy sự kiện này.</p>}
      {venues.size === 1 && <p>Tất cả ở {[...venues][0]}.</p>}
      <p className="plan-actions">
        <Link to={`/admin/events/${id}/sessions/new`} className="button">
          Thêm suất
        </Link>
        {sessions.length > 0 && (
          <Link to={`/events/${id}`} className="button">
            Xem trang của khách
          </Link>
        )}
      </p>
      {groupByDay(sessions).map(([day, ofDay]) => (
        <section key={day}>
          <h3>{day}</h3>
          <ul className="link-rows">
            {ofDay.map(({ id: sessionId, startsAt, venueName, saleOpensAt, isOpen, prices }) => {
              const amounts = prices.map(({ price }) => price)
              return (
                <li key={sessionId}>
                  <Link to={`/admin/events/${id}/sessions/${sessionId}`} className="session-row">
                    <strong>{formatTime(startsAt)}</strong>
                    <span>{venues.size > 1 && venueName}</span>
                    {!isOpen && saleOpensAt && (
                      <span className="sale-opening">Mở bán {formatOpening(saleOpensAt)}</span>
                    )}
                    <span>{formatPriceRange(Math.min(...amounts), Math.max(...amounts))}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      <h2>Thông tin</h2>
      <EventForm
        first={event}
        action="Lưu thông tin"
        onSave={async (info) => {
          setTitle((await saveEvent(id, info)).title)
          return 'Đã lưu.'
        }}
      />
    </main>
  )
}
