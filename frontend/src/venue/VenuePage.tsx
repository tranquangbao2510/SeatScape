import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { APP_NAME } from '../config'
import { HealthStatus } from '../health/HealthStatus'
import { hasWebGL } from './hasWebGL'
import { MAX_SELECTED_SEATS, seatName, toggleSeat } from './seatSelection'
import { ScoreLegend } from './ScoreLegend'
import { SeatScore } from './SeatScore'
import { SelectedSeats } from './SelectedSeats'
import { fetchVenueLayout, type Seat, type VenueLayout } from './venueLayout'

// Three.js nặng, nên chỉ tải khi thật sự cần vẽ.
const VenueScene = lazy(() => import('./scene/VenueScene'))

type State = { kind: 'loading' } | { kind: 'loaded'; layout: VenueLayout } | { kind: 'failed' }

function summary({ seats, tiers }: VenueLayout): string {
  const sections = [...new Set(seats.map((seat) => seat.section))]
  if (sections.length > 1) {
    const counts = sections.map(
      (section) => `${section} ${seats.filter((seat) => seat.section === section).length}`,
    )
    return `${seats.length.toLocaleString('vi-VN')} ghế: ${counts.join(', ')}`
  }
  const first = tiers[0]?.row
  const last = tiers.at(-1)?.row
  return `${seats.length} ghế, ${tiers.length} hàng từ ${first} đến ${last}`
}

export function VenuePage({ code }: { code: string }) {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchVenueLayout(code, controller.signal)
      .then((layout) => setState({ kind: 'loaded', layout }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ kind: 'failed' })
      })
    return () => controller.abort()
  }, [code, attempt])

  function retry() {
    setState({ kind: 'loading' })
    setAttempt((n) => n + 1)
  }

  if (state.kind === 'loading') return <main className="notice">Đang tải khán phòng…</main>

  if (state.kind === 'failed') {
    return (
      <main className="notice">
        <h1>Không tải được khán phòng</h1>
        <HealthStatus />
        <button type="button" onClick={retry}>
          Tải lại
        </button>
      </main>
    )
  }

  return <Venue key={state.layout.code} layout={state.layout} />
}

function Venue({ layout }: { layout: VenueLayout }) {
  const [canDraw3D] = useState(hasWebGL)
  const [selectedIds, setSelectedIds] = useState<readonly number[]>([])
  const [viewedId, setViewedId] = useState<number | null>(null)
  const [hoveredSeat, setHoveredSeat] = useState<Seat | null>(null)
  const [isFull, setIsFull] = useState(false)
  const [showsScores, setShowsScores] = useState(false)
  const [overviewRequests, setOverviewRequests] = useState(0)

  const seatsById = useMemo(() => new Map(layout.seats.map((seat) => [seat.id, seat])), [layout])
  const selectedSeats = useMemo(
    () => selectedIds.flatMap((id) => seatsById.get(id) ?? []),
    [selectedIds, seatsById],
  )
  const viewedSeat = viewedId === null ? null : (seatsById.get(viewedId) ?? null)
  const isSeated = viewedSeat !== null
  /** Ghế đang được giải thích điểm: ghế đang ngồi, không thì ghế vừa chọn sau cùng. */
  const scoredSeat = viewedSeat ?? selectedSeats.at(-1)

  useEffect(() => {
    if (!isSeated) return
    const leaveOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setViewedId(null)
    }
    window.addEventListener('keydown', leaveOnEscape)
    return () => window.removeEventListener('keydown', leaveOnEscape)
  }, [isSeated])

  function toggle(seat: Seat) {
    const next = toggleSeat(selectedIds, seat.id)
    setIsFull(next === selectedIds)
    setSelectedIds(next)
    if (seat.id === viewedId) setViewedId(null)
  }

  function hover(seat: Seat | null) {
    if (seat && seat !== hoveredSeat) setIsFull(false)
    setHoveredSeat(seat)
  }

  function view(seat: Seat) {
    setHoveredSeat(null)
    setIsFull(false)
    // Bấm lại nút của ghế đang ngồi thì đứng dậy.
    setViewedId(seat.id === viewedId ? null : seat.id)
  }

  function showOverview() {
    setHoveredSeat(null)
    setOverviewRequests((n) => n + 1)
  }

  function hint(): string {
    if (viewedSeat) return `${seatName(viewedSeat)}. Kéo để nhìn quanh.`
    if (isFull)
      return `Chỉ chọn được tối đa ${MAX_SELECTED_SEATS} ghế. Bỏ bớt một ghế để chọn ghế khác.`
    if (hoveredSeat) return `${seatName(hoveredSeat)}: ${hoveredSeat.view.score} điểm`
    return 'Bấm vào ghế để chọn. Kéo để xoay. Lăn chuột hoặc dùng hai ngón để phóng to và dời phòng.'
  }

  const sceneClass = isSeated ? ' is-seated' : hoveredSeat ? ' is-hovering' : ''
  return (
    <main className="venue">
      {canDraw3D ? (
        <div
          className={`venue-scene${sceneClass}`}
          role="img"
          aria-label={`Mô hình 3D của ${layout.name}`}
        >
          <Suspense fallback={<p className="notice">Đang dựng phòng 3D…</p>}>
            <VenueScene
              layout={layout}
              selectedSeats={selectedSeats}
              hoveredSeat={hoveredSeat}
              viewedSeat={viewedSeat}
              showsScores={showsScores && !isSeated}
              overviewRequests={overviewRequests}
              onHover={hover}
              onToggle={toggle}
            />
          </Suspense>
        </div>
      ) : (
        <p className="notice">
          Trình duyệt này không vẽ được 3D. Hãy bật tăng tốc phần cứng hoặc dùng trình duyệt khác.
        </p>
      )}
      <header className="venue-header">
        <p>{APP_NAME}</p>
        <h1>{layout.name}</h1>
        <p>{summary(layout)}</p>
        {scoredSeat && <SeatScore seat={scoredSeat} isSeated={isSeated} />}
      </header>
      {canDraw3D && (
        <footer className="venue-footer">
          <SelectedSeats
            seats={selectedSeats}
            viewedSeatId={viewedId}
            onView={view}
            onRemove={toggle}
          />
          {showsScores && !isSeated && <ScoreLegend />}
          <p role="status">{hint()}</p>
          {isSeated ? (
            <button type="button" onClick={() => setViewedId(null)}>
              Về toàn cảnh (Esc)
            </button>
          ) : (
            <div className="venue-actions">
              <button
                type="button"
                aria-pressed={showsScores}
                onClick={() => setShowsScores(!showsScores)}
              >
                Tô màu theo điểm
              </button>
              <button type="button" onClick={showOverview}>
                Về góc ban đầu
              </button>
            </div>
          )}
        </footer>
      )}
    </main>
  )
}
