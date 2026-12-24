import { useRef } from 'react'
import { Link, useSearchParams } from 'react-router'
import { formatDayKey, formatMoney, formatOpening, formatShortDay } from '../format'
import { LoadFailed } from '../LoadFailed'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { daysWithSessions, filterEvents, isFiltering, readFilter } from './eventFilter'
import { EventFilterBar } from './EventFilterBar'
import { fetchEvents, TYPE_NAMES, type EventSummary } from './events'
import { Poster } from './Poster'
import { SeatPreview } from './SeatPreview'

const loadEvents = async (_: null, signal: AbortSignal) => ({
  events: await fetchEvents(_, signal),
  today: formatDayKey(new Date().toISOString()),
})

export function EventListPage() {
  const [data, retry] = useLoaded(loadEvents, null)
  usePageTitle(undefined)

  if (data.kind === 'failed') {
    return <LoadFailed what="danh sách sự kiện" error={data.error} onRetry={retry} />
  }
  return (
    <main>
      <SeatPreview />
      <EventsOnSale data={data.kind === 'loaded' ? data.value : null} />
    </main>
  )
}

/** `data` là `null` khi đang tải. */
function EventsOnSale({ data }: { data: Awaited<ReturnType<typeof loadEvents>> | null }) {
  const [params, setParams] = useSearchParams()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const filter = readFilter(params)
  const isFiltered = isFiltering(filter)
  const found = data && filterEvents(data.events, filter, data.today)
  // Lọc nằm ở giữa trang, và thử nhiều kiểu lọc thì bấm lùi một cái vẫn phải ra khỏi trang này.
  const options = { replace: true, preventScrollReset: true }

  function change(name: string, value: string) {
    setParams((old) => {
      const next = new URLSearchParams(old)
      if (value) next.set(name, value)
      else next.delete(name)
      return next
    }, options)
  }

  function clear() {
    setParams({}, options)
    // Nút vừa bấm sắp biến mất, đừng để người dùng bàn phím bị văng về đầu trang.
    headingRef.current?.focus({ preventScroll: true })
  }

  const clearButton = (
    <button type="button" onClick={clear}>
      Bỏ lọc
    </button>
  )
  return (
    <section
      className={isFiltered ? 'page home-events is-filtered' : 'page home-events'}
      aria-labelledby="on-sale"
    >
      <div className="home-events-title">
        <h2 id="on-sale" ref={headingRef} tabIndex={-1}>
          Sự kiện sắp diễn
        </h2>
        {isFiltered && found?.length !== 0 && clearButton}
      </div>
      {data?.events.length !== 0 && (
        <EventFilterBar
          filter={filter}
          days={data ? daysWithSessions(data.events) : []}
          onChange={change}
        />
      )}
      <p className="visually-hidden" role="status">
        {isFiltered && found && found.length > 0 && `Có ${found.length} sự kiện`}
      </p>
      {!found ? (
        <ul className="event-list is-loading" aria-busy="true" aria-label="Đang tải sự kiện">
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i} className="event-card">
              <span className="poster" />
              <div />
            </li>
          ))}
        </ul>
      ) : found.length > 0 ? (
        <ul className="event-list">
          {found.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </ul>
      ) : data.events.length === 0 ? (
        <p>Chưa có sự kiện nào. Hãy quay lại sau.</p>
      ) : (
        <div className="no-events">
          <p role="alert">Không có sự kiện nào như vậy.</p>
          {clearButton}
        </div>
      )}
    </section>
  )
}

function EventCard({ event }: { event: EventSummary }) {
  const { sessions } = event
  // Có một suất đang bán là mua được rồi. Giờ ISO cùng một dạng nên so theo chữ cũng đúng thứ tự.
  const opening = sessions.every(({ opensAt }) => opensAt)
    ? sessions.map(({ opensAt }) => opensAt!).sort()[0]
    : undefined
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
        <p>Gần nhất: {formatShortDay(sessions[0]!.startsAt)}</p>
        <p className="event-price">
          Từ {formatMoney(Math.min(...sessions.map(({ minPrice }) => minPrice)))}
        </p>
        {opening && <p className="sale-opening">Mở bán {formatOpening(opening)}</p>}
      </div>
    </li>
  )
}
