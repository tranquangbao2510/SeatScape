import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useBlocker, useParams } from 'react-router'
import { ApiError } from '../api'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import {
  fetchPlan,
  listSeats,
  longRows,
  previewPlan,
  savePlan,
  type CurrentPlan,
  type PlanPreview,
  type SeatingPlan,
} from './plan'
import { PlanCanvas } from './PlanCanvas'
import { ZoneFields } from './ZoneFields'
import { MAX_ZONES, newZone, problemsOf, toForms, toPlan, type ZoneForm } from './zoneForm'

/** Gõ xong một chút mới dựng lại, để không gửi yêu cầu cho từng phím. */
const PREVIEW_DELAY_MS = 400
/** Khu mới đứng sau hàng ghế cuối chừng này mét. */
const NEW_ZONE_GAP = 2.5

/** Ban tổ chức chỉnh số ghế, cách bố trí và giá từng khu của một sân. */
export function PlanPage() {
  const { code } = useParams<'code'>()
  const [plan, reload] = useLoaded(fetchPlan, code!)
  usePageTitle(plan.kind === 'loaded' ? `Sơ đồ ${plan.value.name}` : undefined)

  if (plan.kind === 'loading') return <Loading />
  if (plan.kind === 'failed') return <LoadFailed what="sơ đồ" error={plan.error} onRetry={reload} />
  return <PlanEditor key={code} loaded={plan.value} onReload={reload} />
}

/** Kết quả dựng thử của đúng một bản sơ đồ, nhận ra bằng chuỗi JSON của bản đó. */
type Attempt = { of: string; error: string | null }

function explain(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Đã hết phiên đăng nhập. Hãy mở tab khác để đăng nhập lại.'
    const { detail } = (error.body ?? {}) as { detail?: string }
    if (detail && error.status < 500) return detail
  }
  return 'Không gọi được máy chủ. Hãy thử lại.'
}

const isStale = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 409 &&
  (error.body as { reason?: string } | null)?.reason === 'STALE'

function PlanEditor({ loaded, onReload }: { loaded: CurrentPlan; onReload: () => void }) {
  const [saved, setSaved] = useState(loaded)
  const [zones, setZones] = useState(() => toForms(saved.plan))
  const [openKey, setOpenKey] = useState<number | null>(zones[0]?.key ?? null)
  const [preview, setPreview] = useState<PlanPreview | null>(null)
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  /** Tăng lên để dựng thử lại cùng một bản, vì có người vừa giữ hay mua thêm ghế. */
  const [retries, setRetries] = useState(0)
  /** Bản sơ đồ mà người dùng đã đồng ý dời ghế có người giữ hoặc mua. */
  const [agreedTo, setAgreedTo] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null)
  const [mustReload, setMustReload] = useState(false)

  const problems = useMemo(() => problemsOf(zones), [zones])
  const isValid = problems.every((it) => Object.keys(it).length === 0)
  const draft = useMemo(() => (isValid ? JSON.stringify(toPlan(zones)) : null), [isValid, zones])
  const original = useMemo(() => JSON.stringify(toPlan(toForms(saved.plan))), [saved])
  const isChanged = draft !== original

  const { code } = saved
  useEffect(() => {
    if (draft === null) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      previewPlan(code, JSON.parse(draft), controller.signal).then(
        (next) => {
          if (controller.signal.aborted) return
          setPreview(next)
          setAttempt({ of: draft, error: null })
        },
        (error: unknown) => {
          if (!controller.signal.aborted) setAttempt({ of: draft, error: explain(error) })
        },
      )
    }, PREVIEW_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [code, draft, retries])

  useEffect(() => {
    if (!isChanged) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isChanged])
  const blocker = useBlocker(isChanged)

  const isCurrent = draft !== null && attempt?.of === draft
  const previewError = isCurrent ? attempt.error : null
  const isDrawn = isCurrent && previewError === null && preview !== null
  const lost = isDrawn ? preview.impact.lost : []
  const moved = isDrawn ? preview.impact.moved : []
  const hasAgreed = agreedTo === draft
  const canSave = isChanged && isDrawn && !isSaving && !lost.length && (!moved.length || hasAgreed)

  const seatCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const { section } of preview?.layout.seats ?? []) {
      counts.set(section, (counts.get(section) ?? 0) + 1)
    }
    return counts
  }, [preview])
  const warnings = useMemo(
    () => (isDrawn ? longRows(preview.layout, (JSON.parse(draft!) as SeatingPlan).sections) : []),
    [isDrawn, preview, draft],
  )

  function edit(next: ZoneForm[]) {
    setMessage(null)
    setZones(next)
  }

  function addZone() {
    const farthest = Math.max(
      0,
      ...(preview?.layout.seats ?? []).map((seat) => Math.hypot(seat.x, seat.z)),
    )
    const zone = newZone(zones, Math.ceil(farthest + NEW_ZONE_GAP))
    edit([...zones, zone])
    setOpenKey(zone.key)
  }

  async function save() {
    if (!canSave || draft === null) return
    setIsSaving(true)
    setMessage(null)
    try {
      const next = await savePlan(code, {
        revision: saved.revision,
        plan: JSON.parse(draft),
        allowsMoving: hasAgreed,
      })
      setSaved(next)
      setAgreedTo(null)
      setMessage({ text: 'Đã lưu. Các suất sắp diễn đã dùng sơ đồ mới.', isError: false })
    } catch (error) {
      setMessage({ text: explain(error), isError: true })
      setMustReload(isStale(error))
    } finally {
      setIsSaving(false)
      // Ghế vừa lưu có id thật, và có thể vừa có người giữ thêm ghế.
      setRetries((n) => n + 1)
    }
  }

  const total = preview?.layout.seats.length ?? 0
  return (
    <main className="page plan-page">
      <p>
        <Link to="/admin">Quản trị</Link>
      </p>
      <h1>Sơ đồ {saved.name}</h1>
      <div className="plan-layout">
        <section aria-label="Xem trước" className="plan-preview" aria-busy={!isDrawn}>
          {preview ? (
            <PlanCanvas
              preview={preview}
              name={saved.name}
              onPickZone={(section) => {
                const zone = zones.find((it) => it.name.trim() === section)
                if (zone) setOpenKey(zone.key)
              }}
            />
          ) : (
            !previewError && <div className="plan-drawing is-waiting" />
          )}
        </section>

        <section aria-label="Chỉnh sơ đồ" className="plan-form">
          <p aria-live="polite">
            {!isValid
              ? 'Có ô điền chưa đúng, hình đang là bản trước đó.'
              : previewError !== null
                ? 'Chưa dựng được, hình đang là bản trước đó.'
                : isDrawn
                  ? `Tổng cộng ${total.toLocaleString('vi-VN')} ghế, ${zones.length} khu.`
                  : preview
                    ? 'Đang dựng lại…'
                    : 'Đang dựng sơ đồ…'}
          </p>
          {previewError !== null && (
            <>
              <p role="alert">{previewError}</p>
              <button type="button" onClick={() => setRetries((n) => n + 1)}>
                Dựng lại
              </button>
            </>
          )}
          {lost.length > 0 && (
            <p role="alert">
              Chưa lưu được: sơ đồ này bỏ mất {lost.length} ghế đã có người giữ hoặc mua (
              {listSeats(lost)}). Đổi tên khu cũng tính là bỏ khu cũ.
            </p>
          )}
          {moved.length > 0 && (
            <div className="plan-moved">
              <p role="alert">
                {moved.length} ghế đã có người giữ hoặc mua sẽ nằm chỗ khác so với lúc họ chọn (
                {listSeats(moved)}).
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={hasAgreed}
                  onChange={(event) => setAgreedTo(event.target.checked ? draft : null)}
                />{' '}
                Vẫn dời các ghế này
              </label>
            </div>
          )}
          <div className="plan-actions">
            <button
              type="button"
              className="primary"
              disabled={!canSave}
              onClick={() => void save()}
            >
              {isSaving ? 'Đang lưu…' : 'Lưu sơ đồ'}
            </button>
            {isChanged && (
              <button type="button" disabled={isSaving} onClick={() => edit(toForms(saved.plan))}>
                Bỏ các thay đổi
              </button>
            )}
          </div>
          {message && <p role={message.isError ? 'alert' : 'status'}>{message.text}</p>}
          {mustReload && (
            <button type="button" onClick={onReload}>
              Tải bản mới, bỏ các thay đổi ở đây
            </button>
          )}
          {warnings.map(({ section, seats, exits, limit }) => (
            <p key={`${section} ${exits}`}>
              {exits === 0
                ? `${section} có dãy ${seats} ghế không có đường ra. Nên thêm lối đi.`
                : `${section} có dãy ${seats} ghế liền nhau, ${
                    exits === 1 ? 'chỉ ra được một đầu' : 'ra được hai đầu'
                  }. Nên thêm lối đi để mỗi dãy không quá ${limit} ghế, theo tiêu chuẩn nhà hát TCVN 9369.`}
            </p>
          ))}
          {/* Đang lưu thì khoá lại, không thì chữ "Đã lưu" hiện ra bên dưới một bản chưa lưu. */}
          <fieldset className="plan-zones" disabled={isSaving}>
            {zones.map((zone, i) => (
              <ZoneFields
                key={zone.key}
                zone={zone}
                problems={problems[i]!}
                seatCount={isDrawn ? (seatCounts.get(zone.name.trim()) ?? 0) : null}
                isOpen={openKey === zone.key}
                onOpen={(isOpen) =>
                  setOpenKey((key) => (isOpen ? zone.key : key === zone.key ? null : key))
                }
                onChange={(change) =>
                  edit(zones.map((it) => (it.key === zone.key ? { ...it, ...change } : it)))
                }
                onRemove={
                  zones.length > 1
                    ? () => edit(zones.filter((it) => it.key !== zone.key))
                    : undefined
                }
              />
            ))}
            <button type="button" onClick={addZone} disabled={zones.length >= MAX_ZONES}>
              Thêm khu
            </button>
          </fieldset>
        </section>
      </div>
      {blocker.state === 'blocked' && (
        <LeavingDialog onStay={() => blocker.reset()} onLeave={() => blocker.proceed()} />
      )}
    </main>
  )
}

type LeavingDialogProps = { onStay: () => void; onLeave: () => void }

/** Hộp thoại modal của trình duyệt: Tab không ra ngoài, Esc là ở lại, đóng thì trả tiêu điểm về chỗ cũ. */
function LeavingDialog({ onStay, onLeave }: LeavingDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className="plan-leaving"
      role="alertdialog"
      aria-labelledby="plan-leaving-text"
      onClose={onStay}
    >
      <p id="plan-leaving-text">Sơ đồ có thay đổi chưa lưu.</p>
      <button type="button" onClick={() => ref.current!.close()}>
        Ở lại
      </button>
      <button type="button" onClick={onLeave}>
        Bỏ thay đổi và rời đi
      </button>
    </dialog>
  )
}
