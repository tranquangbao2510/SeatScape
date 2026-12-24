import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { Link } from 'react-router'
import { fetchQueues, setMaxInside, type AdminQueue } from '../event/queue'
import { formatOpening, formatWhen } from '../format'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'

const REFRESH_EVERY_MS = 5000
const DEFAULT_MAX_INSIDE = 100
/** Backend không nhận số lớn hơn. */
const LIMIT = 10_000

/** Bật, tắt hàng chờ của từng suất, và xem đang có bao nhiêu người chờ. */
export function QueuesPage() {
  const [queues, retry] = useLoaded(fetchQueues, null)
  usePageTitle('Hàng chờ')

  if (queues.kind === 'loading') return <Loading />
  if (queues.kind === 'failed') {
    return <LoadFailed what="hàng chờ" error={queues.error} onRetry={retry} />
  }
  return <Queues first={queues.value} />
}

function Queues({ first }: { first: AdminQueue[] }) {
  const [queues, setQueues] = useState(first)
  /** Tăng lên mỗi lần đổi, để bỏ câu trả lời của lần hỏi trước đó. */
  const changesRef = useRef(0)
  const [problem, setProblem] = useState<string | null>(null)
  const hasQueue = queues.some(({ maxInside }) => maxInside !== null)

  // Có hàng chờ thì số người thay đổi liên tục.
  useEffect(() => {
    if (!hasQueue) return
    const controller = new AbortController()
    const timer = window.setInterval(() => {
      if (document.hidden) return
      const change = changesRef.current
      fetchQueues(null, controller.signal).then(
        (next) => {
          if (change === changesRef.current) setQueues(next)
        },
        () => {},
      )
    }, REFRESH_EVERY_MS)
    return () => {
      controller.abort()
      window.clearInterval(timer)
    }
  }, [hasQueue])

  async function change(sessionId: number, maxInside: number | null) {
    setProblem(null)
    changesRef.current += 1
    try {
      await setMaxInside(sessionId, maxInside)
      setQueues(await fetchQueues(null))
    } catch {
      setProblem('Chưa đổi được. Hãy tải lại trang rồi thử lại.')
    }
  }

  return (
    <main className="page">
      <p>
        <Link to="/admin">Quản trị</Link>
      </p>
      <h1 id="queues">Hàng chờ</h1>
      <p>
        Suất nào bật hàng chờ thì chỉ chừng đó người được chọn ghế cùng lúc, ai tới sau thì xếp
        hàng. Bật giữa chừng thì người chưa giữ ghế cũng phải vào hàng.
      </p>
      <p role="alert">{problem}</p>
      {queues.length === 0 ? (
        <p>Không có suất nào sắp diễn.</p>
      ) : (
        <div className="table-scroller" role="region" aria-labelledby="queues" tabIndex={0}>
          <table className="queue-table">
            <thead>
              <tr>
                <th scope="col">Suất</th>
                <th scope="col">Hàng chờ</th>
                <th scope="col">Cho vào cùng lúc</th>
                <th scope="col">Đang chọn ghế</th>
                <th scope="col">Đang chờ</th>
              </tr>
            </thead>
            <tbody>
              {queues.map((queue) => (
                <QueueRow key={queue.sessionId} queue={queue} onChange={change} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  )
}

type RowProps = {
  queue: AdminQueue
  onChange: (sessionId: number, maxInside: number | null) => Promise<void>
}

function QueueRow({ queue, onChange }: RowProps) {
  const { sessionId, title, venueName, startsAt, opensAt, maxInside, inside, waiting } = queue
  const nameId = useId()
  /** Đang gửi lên: số người muốn đặt, `null` là đang tắt. */
  const [saving, setSaving] = useState<{ maxInside: number | null } | null>(null)
  /** Số đang gõ, `null` là chưa sửa gì. */
  const [draft, setDraft] = useState<string | null>(null)

  async function save(next: number | null) {
    if (saving) return
    setSaving({ maxInside: next })
    await onChange(sessionId, next)
    setDraft(null)
    setSaving(null)
  }
  const submit = (event: SubmitEvent) => {
    event.preventDefault()
    if (draft !== null) void save(Number(draft))
  }

  return (
    <tr>
      <th scope="row" id={nameId}>
        {title}
        <small>
          {formatWhen(startsAt)}, {venueName}
        </small>
        {opensAt && <small>Mở bán {formatOpening(opensAt)}</small>}
      </th>
      <td>
        <input
          type="checkbox"
          aria-label="Bật hàng chờ"
          aria-describedby={nameId}
          checked={(saving ?? queue).maxInside !== null}
          onChange={(event) => void save(event.target.checked ? DEFAULT_MAX_INSIDE : null)}
        />
      </td>
      {maxInside === null ? (
        <td colSpan={3} />
      ) : (
        <>
          <td>
            <form onSubmit={submit}>
              <input
                type="number"
                aria-label="Cho vào cùng lúc"
                aria-describedby={nameId}
                min={1}
                max={LIMIT}
                required
                value={draft ?? maxInside}
                onChange={(event) => setDraft(event.target.value)}
              />
              {draft !== null && draft !== String(maxInside) && (
                <button type="submit" aria-disabled={saving !== null}>
                  Lưu
                </button>
              )}
            </form>
          </td>
          <td>{inside.toLocaleString('vi-VN')}</td>
          <td>{waiting.toLocaleString('vi-VN')}</td>
        </>
      )}
    </tr>
  )
}
