import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AdvisorDialog } from '../advisor/AdvisorDialog'
import { APP_NAME } from '../config'
import { HoldButton } from '../event/HoldButton'
import { HoldStatus } from '../event/HoldStatus'
import { SaleNotice } from '../event/SaleNotice'
import type { Sale } from '../event/useSale'
import { formatDay, formatMoney, formatPriceRange, formatTime } from '../format'
import { hasWebGL } from './hasWebGL'
import { SeatMap } from './map/SeatMap'
import { loadViewMode, saveViewMode } from './viewMode'
import { MAX_SELECTED_SEATS, seatName, toggleSeat } from './seatSelection'
import { ScoreLegend } from './ScoreLegend'
import { SeatScore } from './SeatScore'
import { SeatStatusLegend } from './SeatStatusLegend'
import { SelectedSeats } from './SelectedSeats'
import { TAKEN_SEATS } from './takenSeats'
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

type Props = {
  layout: VenueLayout
  selectedIds: readonly number[]
  onSelect: (seatIds: readonly number[]) => void
  /** Bỏ trống khi chỉ xem phòng, không bán vé. */
  sale?: Sale
}

function saleSummary({ prices, selectedIds, hold, isHoldingSelection }: Sale): string {
  if (hold && isHoldingSelection) {
    return `Đang giữ ${hold.seatIds.length} ghế: ${formatMoney(hold.total)}`
  }
  if (selectedIds.length > 0) {
    const total = selectedIds.reduce((sum, id) => sum + (prices.get(id) ?? 0), 0)
    return `Đang chọn ${selectedIds.length} ghế: ${formatMoney(total)}`
  }
  const all = [...prices.values()]
  return `Giá vé: ${formatPriceRange(Math.min(...all), Math.max(...all))}`
}

/** Chọn ghế bằng cảnh 3D hoặc sơ đồ 2D, và ngồi thử. */
export function Venue({ layout, selectedIds, onSelect, sale }: Props) {
  const [canDraw3D] = useState(hasWebGL)
  const [isTouch] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  const [preferredMode, setPreferredMode] = useState(loadViewMode)
  const mode = canDraw3D ? preferredMode : '2d'
  const [viewedId, setViewedId] = useState<number | null>(null)
  const [hoveredSeat, setHoveredSeat] = useState<Seat | null>(null)
  /** Vì sao cú bấm vừa rồi không chọn được ghế. */
  const [refusal, setRefusal] = useState<string | null>(null)
  const [showsScores, setShowsScores] = useState(false)
  const [overviewRequests, setOverviewRequests] = useState(0)

  const seatsById = useMemo(() => new Map(layout.seats.map((seat) => [seat.id, seat])), [layout])
  const selectedSeats = useMemo(
    () => selectedIds.flatMap((id) => seatsById.get(id) ?? []),
    [selectedIds, seatsById],
  )
  const viewedSeat = viewedId === null ? null : (seatsById.get(viewedId) ?? null)
  const isSeated = viewedSeat !== null
  // Ghế đang ngồi thử vừa có người khác lấy thì đứng dậy, vì nút của ghế đó không còn nữa.
  if (viewedId !== null && !selectedIds.includes(viewedId)) setViewedId(null)
  /** Ngồi thử luôn là 3D. Đứng dậy thì về lại sơ đồ nếu trước đó đang xem sơ đồ. */
  const showsMap = mode === '2d' && !isSeated
  // Mở bằng sơ đồ thì chưa tải 3D. Đã dựng 3D rồi thì giữ lại, để không mất góc đang xem.
  const [has3D, setHas3D] = useState(!showsMap)
  if (!showsMap && !has3D) setHas3D(true)

  const pageRef = useRef<HTMLElement>(null)
  const advisorRef = useRef<HTMLDialogElement>(null)
  /** Nút vừa bấm sắp biến mất thì người dùng bàn phím đi tiếp từ phần tử này. */
  const nextFocusRef = useRef<string | null>(null)
  const focusedRef = useRef<Element | null>(null)
  useLayoutEffect(() => {
    // Nút cũng có thể tự biến mất, ví dụ hết giờ giữ hay ghế bị người khác lấy.
    const isLost = focusedRef.current?.isConnected === false
    const next = nextFocusRef.current ?? (isLost ? '.venue-actions button' : null)
    nextFocusRef.current = null
    if (next && document.activeElement === document.body) {
      pageRef.current?.querySelector<HTMLElement | SVGElement>(next)?.focus()
    }
  })
  /** Ghế đang được giải thích điểm: ghế đang ngồi, không thì ghế vừa chọn sau cùng. */
  const scoredSeat = viewedSeat ?? selectedSeats.at(-1)

  const priceOf = (seat: Seat) => sale?.prices.get(seat.id)

  function standUp() {
    nextFocusRef.current = `[data-view="${viewedId}"]`
    setViewedId(null)
  }

  useEffect(() => {
    if (viewedId === null) return
    const leaveOnEscape = (event: KeyboardEvent) => {
      // Đang mở hộp tư vấn thì Esc chỉ đóng hộp đó.
      if (event.key !== 'Escape' || advisorRef.current?.open) return
      nextFocusRef.current = `[data-view="${viewedId}"]`
      setViewedId(null)
    }
    window.addEventListener('keydown', leaveOnEscape)
    return () => window.removeEventListener('keydown', leaveOnEscape)
  }, [viewedId])

  const maxSeats = sale?.maxSeats ?? MAX_SELECTED_SEATS

  function whyNot(seat: Seat): string | null {
    if (sale && !sale.onSale) return 'Suất này đã ngừng bán nên không chọn ghế được.'
    const status = sale?.taken.get(seat.id)
    if (status) return `${seatName(seat)}: ${TAKEN_SEATS[status].label}. Hãy chọn ghế khác.`
    if (selectedIds.length < maxSeats) return null
    return `Chỉ chọn được tối đa ${maxSeats} ghế. Bỏ bớt một ghế để chọn ghế khác.`
  }

  function toggle(seat: Seat) {
    const reason = selectedIds.includes(seat.id) ? null : whyNot(seat)
    setRefusal(reason)
    if (!reason) onSelect(toggleSeat(selectedIds, seat.id, maxSeats))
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
    if (seat && seat !== hoveredSeat) setRefusal(null)
    setHoveredSeat(seat)
  }

  function view(seat: Seat) {
    setHoveredSeat(null)
    setRefusal(null)
    // Bấm lại nút của ghế đang ngồi thì đứng dậy.
    setViewedId(seat.id === viewedId ? null : seat.id)
  }

  function showOverview() {
    setHoveredSeat(null)
    setOverviewRequests((n) => n + 1)
  }

  /** Chọn cả nhóm ghế được gợi ý, rồi bay tới ghế ở giữa nhóm. */
  function pickAdvice(seats: Seat[]) {
    advisorRef.current?.close()
    setHoveredSeat(null)
    setRefusal(null)
    onSelect(seats.map((seat) => seat.id))
    const middle = seats[Math.floor((seats.length - 1) / 2)]!
    setViewedId(canDraw3D ? middle.id : null)
    // Máy không vẽ được 3D thì chỉ có sơ đồ, đang phóng to thì phải kéo tới chỗ vừa chọn.
    if (!canDraw3D) {
      pageRef.current
        ?.querySelector(`[data-seat="${middle.id}"]`)
        ?.scrollIntoView({ block: 'center', inline: 'center' })
    }
  }

  function switchMode() {
    const next = mode === '2d' ? '3d' : '2d'
    setHoveredSeat(null)
    setRefusal(null)
    setPreferredMode(next)
    saveViewMode(next)
  }

  function hint(): string {
    if (viewedSeat) return `${seatName(viewedSeat)}. Kéo để nhìn quanh.`
    if (refusal) return refusal
    if (hoveredSeat) {
      const status = sale?.taken.get(hoveredSeat.id)
      if (status) return `${seatName(hoveredSeat)}: ${TAKEN_SEATS[status].label}`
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

  const isClosed = sale?.onSale === false
  const canPick = hoveredSeat && !isClosed && !sale?.taken.has(hoveredSeat.id)
  const sceneClass = isSeated ? ' is-seated' : canPick ? ' is-hovering' : ''
  return (
    <main
      ref={pageRef}
      className={showsMap ? 'venue is-map' : 'venue'}
      onFocus={(event) => (focusedRef.current = event.target)}
      onBlur={() => (focusedRef.current = null)}
    >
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
              taken={sale?.taken}
              // Đang ẩn sau sơ đồ thì khỏi tô lại cả phòng theo từng ghế con trỏ đi qua.
              hoveredSeat={showsMap ? null : hoveredSeat}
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
            {isClosed && <p>Suất này đã ngừng bán.</p>}
            <p aria-live="polite">{saleSummary(sale)}</p>
            <HoldStatus sale={sale} />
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
            prices={sale?.prices}
            taken={sale?.taken}
            isClosed={isClosed}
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
      {sale && <SaleNotice sale={sale} />}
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
        {sale && !isSeated && <SeatStatusLegend />}
        {showsScores && !isSeated && <ScoreLegend />}
        {/* Trong sơ đồ, trình đọc màn hình đã đọc tên từng ghế, đọc thêm ở đây là hai lần. */}
        <p role="status" aria-live={showsMap ? 'off' : 'polite'}>
          {hint()}
        </p>
        {showsMap && refusal && (
          <p role="alert" className="visually-hidden">
            {refusal}
          </p>
        )}
        <div className="venue-actions">
          {sale && <HoldButton sale={sale} />}
          {sale?.onSale && (
            <button type="button" onClick={() => advisorRef.current?.showModal()}>
              Tư vấn ghế
            </button>
          )}
          {isSeated ? (
            <button type="button" onClick={standUp}>
              {mode === '2d' ? 'Về sơ đồ (Esc)' : 'Về toàn cảnh (Esc)'}
            </button>
          ) : (
            <>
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
            </>
          )}
        </div>
      </footer>
      {sale?.onSale && (
        <AdvisorDialog
          ref={advisorRef}
          sessionId={sale.session.id}
          maxSeats={sale.maxSeats}
          seatsById={seatsById}
          prices={sale.prices}
          taken={sale.taken}
          onPick={pickAdvice}
        />
      )}
    </main>
  )
}
