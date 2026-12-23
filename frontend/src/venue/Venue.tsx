import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { APP_NAME } from '../config'
import type { SeatOffer, SessionDetail } from '../event/events'
import { formatDay, formatMoney, formatPriceRange, formatTime } from '../format'
import { hasWebGL } from './hasWebGL'
import { SeatMap } from './map/SeatMap'
import { loadViewMode, saveViewMode } from './viewMode'
import { MAX_SELECTED_SEATS, seatName, toggleSeat } from './seatSelection'
import { ScoreLegend } from './ScoreLegend'
import { SeatScore } from './SeatScore'
import { SelectedSeats } from './SelectedSeats'
import type { Seat, VenueLayout } from './venueLayout'

// Three.js nặng, nên chỉ tải khi thật sự cần vẽ.
const VenueScene = lazy(() => import('./scene/VenueScene'))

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

type Sale = { session: SessionDetail; offers: ReadonlyMap<number, SeatOffer> }

type Props = {
  layout: VenueLayout
  /** Bỏ trống khi chỉ xem phòng, không bán vé. */
  sale?: Sale
}

function saleSummary({ offers }: Sale, selectedIds: readonly number[]): string {
  if (selectedIds.length > 0) {
    const total = selectedIds.reduce((sum, id) => sum + (offers.get(id)?.price ?? 0), 0)
    return `Đang chọn ${selectedIds.length} ghế: ${formatMoney(total)}`
  }
  const prices = [...offers.values()].map(({ price }) => price)
  return `Giá vé: ${formatPriceRange(Math.min(...prices), Math.max(...prices))}`
}

/** Chọn ghế bằng cảnh 3D hoặc sơ đồ 2D, và ngồi thử. */
export function Venue({ layout, sale }: Props) {
  const [canDraw3D] = useState(hasWebGL)
  const [isTouch] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  const [preferredMode, setPreferredMode] = useState(loadViewMode)
  const mode = canDraw3D ? preferredMode : '2d'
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
  /** Ngồi thử luôn là 3D. Đứng dậy thì về lại sơ đồ nếu trước đó đang xem sơ đồ. */
  const showsMap = mode === '2d' && !isSeated
  // Mở bằng sơ đồ thì chưa tải 3D. Đã dựng 3D rồi thì giữ lại, để không mất góc đang xem.
  const [has3D, setHas3D] = useState(!showsMap)
  if (!showsMap && !has3D) setHas3D(true)

  const pageRef = useRef<HTMLElement>(null)
  /** Nút vừa bấm sắp biến mất thì người dùng bàn phím đi tiếp từ phần tử này. */
  const nextFocusRef = useRef<string | null>(null)
  useLayoutEffect(() => {
    const next = nextFocusRef.current
    nextFocusRef.current = null
    if (next && document.activeElement === document.body) {
      pageRef.current?.querySelector<HTMLElement | SVGElement>(next)?.focus()
    }
  }, [selectedIds, viewedId])
  /** Ghế đang được giải thích điểm: ghế đang ngồi, không thì ghế vừa chọn sau cùng. */
  const scoredSeat = viewedSeat ?? selectedSeats.at(-1)

  const priceOf = (seat: Seat) => sale?.offers.get(seat.id)?.price

  function standUp() {
    nextFocusRef.current = `[data-view="${viewedId}"]`
    setViewedId(null)
  }

  useEffect(() => {
    if (viewedId === null) return
    const leaveOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      nextFocusRef.current = `[data-view="${viewedId}"]`
      setViewedId(null)
    }
    window.addEventListener('keydown', leaveOnEscape)
    return () => window.removeEventListener('keydown', leaveOnEscape)
  }, [viewedId])

  function toggle(seat: Seat) {
    const next = toggleSeat(selectedIds, seat.id)
    setIsFull(next === selectedIds)
    setSelectedIds(next)
    if (seat.id === viewedId) setViewedId(null)
  }

  function remove(seat: Seat) {
    const index = selectedIds.indexOf(seat.id)
    const neighbor = selectedIds[index + 1] ?? selectedIds[index - 1]
    nextFocusRef.current =
      neighbor === undefined
        ? '.map-seat[tabindex="0"], .view-switch'
        : `[data-remove="${neighbor}"]`
    toggle(seat)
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

  function switchMode() {
    const next = mode === '2d' ? '3d' : '2d'
    setHoveredSeat(null)
    setIsFull(false)
    setPreferredMode(next)
    saveViewMode(next)
  }

  const fullMessage = `Chỉ chọn được tối đa ${MAX_SELECTED_SEATS} ghế. Bỏ bớt một ghế để chọn ghế khác.`

  function hint(): string {
    if (viewedSeat) return `${seatName(viewedSeat)}. Kéo để nhìn quanh.`
    if (isFull) return fullMessage
    if (hoveredSeat) {
      const price = priceOf(hoveredSeat)
      const text = `${seatName(hoveredSeat)}: ${hoveredSeat.view.score} điểm`
      return price === undefined ? text : `${text}, ${formatMoney(price)}`
    }
    if (showsMap) {
      return isTouch
        ? 'Chạm vào ghế để chọn. Ghế còn nhỏ thì chạm lần đầu để phóng to.'
        : 'Bấm vào ghế để chọn. Lăn chuột hoặc bấm + để phóng to, kéo để dời. Bàn phím: mũi tên và phím cách.'
    }
    return 'Bấm vào ghế để chọn. Kéo để xoay. Lăn chuột hoặc dùng hai ngón để phóng to và dời phòng.'
  }

  const sceneClass = isSeated ? ' is-seated' : hoveredSeat ? ' is-hovering' : ''
  return (
    <main ref={pageRef} className={showsMap ? 'venue is-map' : 'venue'}>
      {has3D && (
        <div
          className={`venue-scene${sceneClass}`}
          // Chỉ ẩn chứ không gỡ ra: đứng yên thì cảnh 3D không vẽ lại nên không tốn máy.
          style={{ visibility: showsMap ? 'hidden' : 'visible' }}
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
      )}
      <header className="venue-header">
        <p>{APP_NAME}</p>
        {sale ? (
          <>
            <h1>{sale.session.title}</h1>
            <p>
              {formatTime(sale.session.startsAt)}, {formatDay(sale.session.startsAt)}, {layout.name}
            </p>
            {!sale.session.onSale && <p>Suất này đã ngừng bán.</p>}
            <p aria-live="polite">{saleSummary(sale, selectedIds)}</p>
          </>
        ) : (
          <>
            <h1>{layout.name}</h1>
            <p>{summary(layout)}</p>
          </>
        )}
        {!canDraw3D && <p>Trình duyệt này không vẽ được 3D nên chỉ có sơ đồ.</p>}
        {scoredSeat && !showsMap && (
          <SeatScore seat={scoredSeat} price={priceOf(scoredSeat)} isSeated={isSeated} />
        )}
      </header>
      {mode === '2d' && (
        // Ngồi thử thì ẩn, để lúc đứng dậy vẫn đúng chỗ đang phóng to.
        <div className="venue-map" hidden={isSeated}>
          <SeatMap
            layout={layout}
            offers={sale?.offers}
            selectedIds={selectedIds}
            showsScores={showsScores}
            onHover={hover}
            onToggle={toggle}
          />
        </div>
      )}
      {scoredSeat && showsMap && (
        <SeatScore seat={scoredSeat} price={priceOf(scoredSeat)} isSeated={false} />
      )}
      <footer className="venue-footer">
        <SelectedSeats
          seats={selectedSeats}
          viewedSeatId={viewedId}
          onView={canDraw3D ? view : undefined}
          onRemove={remove}
        />
        {showsMap && selectedSeats.length === 0 && (
          // Giữ sẵn chỗ, để chọn ghế đầu tiên thì sơ đồ không co lại dưới con trỏ.
          <p className="no-seats">Chưa chọn ghế nào.</p>
        )}
        {showsScores && !isSeated && <ScoreLegend />}
        {/* Trong sơ đồ, trình đọc màn hình đã đọc tên từng ghế, đọc thêm ở đây là hai lần. */}
        <p role="status" aria-live={showsMap ? 'off' : 'polite'}>
          {hint()}
        </p>
        {showsMap && isFull && (
          <p role="alert" className="visually-hidden">
            {fullMessage}
          </p>
        )}
        {isSeated ? (
          <button type="button" onClick={standUp}>
            {mode === '2d' ? 'Về sơ đồ (Esc)' : 'Về toàn cảnh (Esc)'}
          </button>
        ) : (
          <div className="venue-actions">
            {canDraw3D && (
              <button type="button" className="view-switch" onClick={switchMode}>
                {mode === '2d' ? 'Phòng 3D' : 'Sơ đồ 2D'}
              </button>
            )}
            <button
              type="button"
              aria-pressed={showsScores}
              onClick={() => setShowsScores(!showsScores)}
            >
              Tô màu theo điểm
            </button>
            {!showsMap && (
              <button type="button" onClick={showOverview}>
                Về góc ban đầu
              </button>
            )}
          </div>
        )}
      </footer>
    </main>
  )
}
