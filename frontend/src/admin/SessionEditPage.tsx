import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAccount } from '../account/account'
import { ApiError } from '../api'
import { FormField } from '../FormField'
import { formatMoney, formatWhen } from '../format'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { NotFoundPage } from '../NotFoundPage'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { CancelSession } from './CancelSession'
import type { JustDone } from './EventEditPage'
import { PriceFields } from './PriceFields'
import { checkPrices, fromForm, toForm } from './priceForm'
import {
  addSessions,
  deleteSession,
  explain,
  fetchManagedEvent,
  fetchRooms,
  saveSession,
  type ManagedEvent,
  type ManagedSession,
  type Room,
} from './programme'
import { listStarts, MAX_NEW_SESSIONS, parseTimes, toDate, toVietnam, WEEKDAYS } from './showtimes'

const fetchAll = async (eventId: string, signal: AbortSignal) => {
  const [event, rooms] = await Promise.all([fetchManagedEvent(eventId, signal), fetchRooms(signal)])
  return { event, rooms }
}

/** Thêm suất, có thể nhiều ngày nhiều giờ một lúc, hoặc sửa một suất đã có. */
export function SessionEditPage() {
  const { id, sessionId } = useParams<'id' | 'sessionId'>()
  const [data, retry] = useLoaded(fetchAll, id!)

  if (data.kind === 'loading') return <Loading />
  if (data.kind === 'failed') {
    return <LoadFailed what="sự kiện" error={data.error} onRetry={retry} />
  }
  const { event, rooms } = data.value
  const session = event.sessions.find((it) => String(it.id) === sessionId)
  if (!session && sessionId !== 'new') return <NotFoundPage />
  return <SessionForm key={sessionId} event={event} rooms={rooms} session={session ?? null} />
}

type Problems = {
  dates?: string
  times?: string
  openingDate?: string
  openingTime?: string
  prices: ReturnType<typeof checkPrices>
}
const NO_PROBLEMS: Problems = { prices: new Map() }

type Props = {
  event: ManagedEvent
  rooms: Room[]
  /** `null` là thêm suất mới. */
  session: ManagedSession | null
}

function SessionForm({ event, rooms, session }: Props) {
  const navigate = useNavigate()
  const { setAccount } = useAccount()
  // Suất mới thường ở cùng phòng, cùng giá với suất đã có.
  const like = session ?? event.sessions.at(-1)
  const [room, setRoom] = useState(
    () => rooms.find(({ code }) => code === like?.venueCode) ?? rooms[0]!,
  )
  const [followsPlan, setFollowsPlan] = useState(
    room.planPrices.length > 0 && (like?.followsPlan ?? true),
  )
  const [prices, setPrices] = useState(() => toForm(room.sections, like?.prices ?? room.planPrices))
  const start = session && toVietnam(new Date(session.startsAt))
  const [today] = useState(() => toVietnam(new Date()).date)
  const [from, setFrom] = useState(start?.date ?? today)
  const [to, setTo] = useState(start?.date ?? today)
  const [days, setDays] = useState(() => WEEKDAYS.map(({ day }) => day))
  const [timesText, setTimesText] = useState(start?.time ?? '')
  // Hẹn giờ mở bán cho suất trước rồi thì suất thêm sau thường cũng mở bán cùng lúc.
  const opening =
    like?.saleOpensAt && (session || !like.isOpen) ? toVietnam(new Date(like.saleOpensAt)) : null
  const [hasOpening, setHasOpening] = useState(opening !== null)
  const [openingDate, setOpeningDate] = useState(opening?.date ?? today)
  const [openingText, setOpeningText] = useState(opening?.time ?? '')
  const [problems, setProblems] = useState(NO_PROBLEMS)
  const [error, setError] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const title = session ? 'Sửa suất' : 'Thêm suất'
  usePageTitle(`${title}, ${event.title}`)

  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [problems])

  const isLocked = session?.hasBuyers ?? false
  const lastDay = session ? from : to
  const isManyDays = lastDay > from
  const times = parseTimes(timesText)

  function changeRoom(code: string) {
    const next = rooms.find((it) => it.code === code)!
    const known = event.sessions.findLast((it) => it.venueCode === code)
    setRoom(next)
    setFollowsPlan(next.planPrices.length > 0 && (known?.followsPlan ?? true))
    setPrices(toForm(next.sections, known?.prices ?? next.planPrices))
  }

  /** Các giờ sẽ gửi lên, hoặc vì sao chưa gửi được. */
  function readStarts(): { starts: string[] } | Omit<Problems, 'prices'> {
    if (!from || !lastDay) return { dates: 'Chọn ngày diễn.' }
    if (lastDay < from) return { dates: 'Ngày cuối đang đứng trước ngày đầu.' }
    if (!times) return { times: 'Có chỗ không phải là giờ. Gõ như 19:30.' }
    if (times.length === 0) return { times: 'Nhập giờ diễn, ví dụ 19:30.' }
    if (session && times.length > 1) return { times: 'Một suất chỉ có một giờ.' }
    const chosen = isManyDays ? days : WEEKDAYS.map(({ day }) => day)
    if (chosen.length === 0) return { dates: 'Chọn ít nhất một thứ.' }
    // Đã có người mua thì giờ giữ nguyên, kể cả khi vừa qua giờ đó. Backend sẽ nói rõ.
    if (isLocked) return { starts: [`${from}T${times[0]}`] }
    const starts = listStarts(from, lastDay, chosen, times, new Date())
    if (starts.length > MAX_NEW_SESSIONS) {
      return { dates: `Mỗi lần thêm được nhiều nhất ${MAX_NEW_SESSIONS} suất.` }
    }
    if (starts.length === 0) {
      return isManyDays
        ? { dates: 'Không có ngày nào hợp với các thứ đã chọn.' }
        : { times: 'Giờ này đã qua rồi.' }
    }
    return { starts }
  }

  /** Giờ mở bán sẽ gửi lên, `null` là bán ngay, hoặc vì sao chưa gửi được. */
  function readOpening(
    firstStart: string | undefined,
  ): { saleOpensAt: string | null } | Omit<Problems, 'prices'> {
    if (!hasOpening) return { saleOpensAt: null }
    if (!openingDate) return { openingDate: 'Chọn ngày mở bán.' }
    const openingTimes = parseTimes(openingText)
    if (openingTimes?.length !== 1) return { openingTime: 'Nhập một giờ, ví dụ 10:00.' }
    const saleOpensAt = `${openingDate}T${openingTimes[0]}`
    // Để nguyên giờ cũ thì đã qua cũng không sao.
    const isKept = session && openingDate === opening?.date && openingTimes[0] === opening.time
    if (!isKept && toDate(saleOpensAt) <= new Date()) {
      return { openingTime: 'Giờ này đã qua rồi. Muốn bán ngay thì bỏ tick hẹn giờ.' }
    }
    if (firstStart && saleOpensAt >= firstStart) {
      return { openingTime: 'Giờ mở bán phải trước giờ diễn.' }
    }
    return { saleOpensAt }
  }

  /** Quay về trang sự kiện sau khi gửi xong. */
  async function send(request: () => Promise<unknown>, done: string) {
    setError(null)
    setIsSending(true)
    try {
      await request()
      void navigate(`/admin/events/${event.id}`, { state: { done } satisfies JustDone })
    } catch (e) {
      setError(explain(e))
      if (e instanceof ApiError && e.status === 401) setAccount(null)
      setIsSending(false)
    }
  }

  function submit(submitted: SubmitEvent) {
    submitted.preventDefault()
    const read = readStarts()
    const wrongPrices = followsPlan ? NO_PROBLEMS.prices : checkPrices(prices)
    const open = readOpening('starts' in read ? read.starts[0] : undefined)
    if (!('starts' in read) || !('saleOpensAt' in open) || wrongPrices.size > 0) {
      setError(null)
      setProblems({
        ...('starts' in read ? {} : read),
        ...('saleOpensAt' in open ? {} : open),
        prices: wrongPrices,
      })
      return
    }
    setProblems(NO_PROBLEMS)
    const { starts } = read
    const common = {
      venueCode: room.code,
      saleOpensAt: open.saleOpensAt,
      prices: followsPlan ? null : fromForm(prices),
    }
    if (session) {
      const when = formatWhen(toDate(starts[0]!).toISOString())
      void send(
        () => saveSession(session.id, { ...common, startsAt: starts[0]! }),
        `Đã lưu suất ${when}.`,
      )
    } else {
      void send(
        () => addSessions(event.id, { ...common, startsAt: starts }),
        `Đã thêm ${starts.length} suất.`,
      )
    }
  }

  const read = session ? null : readStarts()
  const dateProps = {
    type: 'date',
    min: today,
    disabled: isLocked,
    'aria-invalid': problems.dates !== undefined,
    'aria-describedby': problems.dates && 'session-from-problem',
  }
  return (
    <main className="page narrow">
      <p>
        <Link to={`/admin/events/${event.id}`}>{event.title}</Link>
      </p>
      <h1>{title}</h1>
      {isLocked && (
        <p>
          Đã có người giữ ghế hoặc đặt vé nên chỉ đổi được giá, hoặc huỷ cả suất. Ghế đang giữ và đã
          bán vẫn theo giá cũ.
        </p>
      )}
      <form ref={formRef} className="account-form programme-form" noValidate onSubmit={submit}>
        <FormField id="session-room" label="Phòng" problem={undefined}>
          <select
            id="session-room"
            value={room.code}
            disabled={isLocked}
            onChange={(changed) => changeRoom(changed.target.value)}
          >
            {rooms.map(({ code, name, seatCount }) => (
              <option key={code} value={code}>
                {name} ({seatCount.toLocaleString('vi-VN')} ghế)
              </option>
            ))}
          </select>
        </FormField>
        <div className="form-pair">
          <FormField
            id="session-from"
            label={session ? 'Ngày' : 'Từ ngày'}
            problem={problems.dates}
          >
            <input
              {...dateProps}
              id="session-from"
              value={from}
              onChange={(changed) => {
                const next = changed.target.value
                setFrom(next)
                if (to < next) setTo(next)
              }}
            />
          </FormField>
          {!session && (
            <FormField id="session-to" label="Tới ngày" problem={undefined}>
              <input
                {...dateProps}
                id="session-to"
                min={from}
                value={to}
                onChange={(changed) => setTo(changed.target.value)}
              />
            </FormField>
          )}
        </div>
        {isManyDays && (
          <fieldset className="weekdays">
            <legend>Vào các thứ</legend>
            {WEEKDAYS.map(({ day, name }) => (
              <label key={day}>
                <input
                  type="checkbox"
                  checked={days.includes(day)}
                  onChange={(changed) =>
                    setDays(
                      changed.target.checked ? [...days, day] : days.filter((it) => it !== day),
                    )
                  }
                />
                {name}
              </label>
            ))}
          </fieldset>
        )}
        <FormField
          id="session-times"
          label={session ? 'Giờ diễn' : 'Giờ diễn (nhiều giờ thì thêm dấu phẩy)'}
          problem={problems.times}
        >
          <input
            id="session-times"
            autoComplete="off"
            placeholder={session ? '19:30' : '10:00, 19:30'}
            disabled={isLocked}
            value={timesText}
            aria-invalid={problems.times !== undefined}
            aria-describedby={problems.times && 'session-times-problem'}
            onChange={(changed) => setTimesText(changed.target.value)}
          />
        </FormField>

        <label className="check-row">
          <input
            type="checkbox"
            checked={hasOpening}
            disabled={isLocked}
            onChange={(changed) => setHasOpening(changed.target.checked)}
          />
          Hẹn giờ mở bán, bỏ tick là bán ngay
        </label>
        {hasOpening && (
          <div className="form-pair">
            <FormField id="opening-date" label="Ngày mở bán" problem={problems.openingDate}>
              <input
                type="date"
                id="opening-date"
                min={today}
                disabled={isLocked}
                value={openingDate}
                aria-invalid={problems.openingDate !== undefined}
                aria-describedby={problems.openingDate && 'opening-date-problem'}
                onChange={(changed) => setOpeningDate(changed.target.value)}
              />
            </FormField>
            <FormField id="opening-time" label="Giờ mở bán" problem={problems.openingTime}>
              <input
                id="opening-time"
                autoComplete="off"
                placeholder="10:00"
                disabled={isLocked}
                value={openingText}
                aria-invalid={problems.openingTime !== undefined}
                aria-describedby={problems.openingTime && 'opening-time-problem'}
                onChange={(changed) => setOpeningText(changed.target.value)}
              />
            </FormField>
          </div>
        )}

        <fieldset className="price-fields">
          <legend>Giá vé</legend>
          {room.planPrices.length > 0 && (
            <label className="check-row">
              <input
                type="checkbox"
                checked={followsPlan}
                onChange={(changed) => setFollowsPlan(changed.target.checked)}
              />
              Theo giá trong sơ đồ sân, sơ đồ đổi giá thì đổi theo
            </label>
          )}
          {followsPlan ? (
            <p>
              {room.planPrices
                .map(({ section, price }) => `${section} ${formatMoney(price)}`)
                .join(', ')}
            </p>
          ) : (
            <PriceFields form={prices} problems={problems.prices} onChange={setPrices} />
          )}
        </fieldset>

        {error && <p role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={isSending}>
          {session
            ? 'Lưu suất'
            : read && 'starts' in read
              ? `Thêm ${read.starts.length} suất`
              : 'Thêm suất'}
        </button>
      </form>
      {session && <CancelSession eventId={event.id} session={session} />}
      {session && !isLocked && (
        <p>
          Tạo nhầm thì xoá hẳn được, vì chưa ai đặt vé.{' '}
          <button
            type="button"
            disabled={isSending}
            onClick={() =>
              void send(
                () => deleteSession(session.id),
                `Đã xoá suất ${formatWhen(session.startsAt)}.`,
              )
            }
          >
            Xoá suất này
          </button>
        </p>
      )}
    </main>
  )
}
