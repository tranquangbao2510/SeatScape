import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { AdvisorDialog } from '../advisor/AdvisorDialog'
import { BackLink } from '../BackLink'
import { HoldButton } from '../event/HoldButton'
import { HoldStatus } from '../event/HoldStatus'
import { SaleNotice } from '../event/SaleNotice'
import { seatLink, type SeatLink } from '../event/seatLink'
import { ShareButton } from '../event/ShareButton'
import type { Sale } from '../event/useSale'
import { formatMoney, formatOpening, formatPriceRange, formatWhen } from '../format'
import { hasWebGL } from './hasWebGL'
import { SeatMap } from './map/SeatMap'
import { loadViewMode, saveViewMode, type ViewMode } from './viewMode'
import { MAX_SELECTED_SEATS, seatName, toggleSeat } from './seatSelection'
import type { ZoomSeat } from './scene/CameraRig'
import { loadScene } from './scene/loadScene'
import { PriceLegend } from './PriceLegend'
import { ScoreLegend } from './ScoreLegend'
import { seatPrices } from './seatPrices'
import { SeatComparison } from './SeatComparison'
import { SeatScore } from './SeatScore'
import { SeatStatusLegend } from './SeatStatusLegend'
import { SelectedSeats } from './SelectedSeats'
import { SharedSeats } from './SharedSeats'
import { scoreColor } from './seatView'
import { TAKEN_SEATS } from './takenSeats'
import { useViewedSeats } from './useViewedSeats'
import { FABRIC_COLORS, type Seat, type VenueLayout } from './venueLayout'
import { ZoomButtons } from './ZoomButtons'

const VenueScene = lazy(loadScene)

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

/** Người tham gia đang làm thử để đo thời gian chọn ghế. Không gắn với suất nào nên không giữ, không bán. */
export type StudyTask = {
  /** Chỉ được dùng cách xem này. Ở sơ đồ 2D thì không ngồi thử được, vì ngồi thử là 3D. */
  mode: ViewMode
  prices: ReadonlyMap<number, number>
  prompt: string
  /** Bấm nút chính thì nhận lý do chưa được, hoặc `null` là đã nhận. */
  onFinish: () => string | null
  finishLabel: string
  onStop: () => void
  /** Vừa ngồi thử hoặc so sánh. */
  onLook: () => void
  /** Phòng đã hiện ra và bấm được. */
  onReady: () => void
}

type Props = {
  layout: VenueLayout
  selectedIds: readonly number[]
  onSelect: (seatIds: readonly number[]) => void
  /** Bỏ trống khi chỉ xem phòng, không bán vé. */
  sale?: Sale
  /** Ghế và góc nhìn bạn bè gửi. Phải là các mảng cố định. */
  link?: SeatLink
  study?: StudyTask
}

const NO_LINK: SeatLink = { seatIds: [], viewedIds: [] }

function saleSummary({ prices, selectedIds, hold, isHoldingSelection }: Sale): string {
  if (hold && isHoldingSelection) {
    return `Đang giữ ${hold.seatIds.length} ghế: ${formatMoney(hold.total)}`
  }
  return priceSummary(prices, selectedIds)
}

function priceSummary(prices: ReadonlyMap<number, number>, selectedIds: readonly number[]): string {
  if (selectedIds.length > 0) {
    const total = selectedIds.reduce((sum, id) => sum + (prices.get(id) ?? 0), 0)
    return `Đang chọn ${selectedIds.length} ghế: ${formatMoney(total)}`
  }
  const all = [...prices.values()]
  return `Giá vé: ${formatPriceRange(Math.min(...all), Math.max(...all))}`
}

type Tint = 'fabric' | 'price' | 'score'

/** Chọn ghế bằng cảnh 3D hoặc sơ đồ 2D, và ngồi thử. */
export function Venue({ layout, selectedIds, onSelect, sale, link = NO_LINK, study }: Props) {
  const [canDraw3D] = useState(hasWebGL)
  const [isTouch] = useState(() => window.matchMedia('(pointer: coarse)').matches)
  const [preferredMode, setPreferredMode] = useState(loadViewMode)
  const mode = study?.mode ?? (canDraw3D ? preferredMode : '2d')
  const canSit = canDraw3D && study?.mode !== '2d'
  /** Ghế bạn bè gửi mà mình chưa chọn. */
  const sharedIds = useMemo(
    () => link.seatIds.filter((id) => !selectedIds.includes(id)),
    [link, selectedIds],
  )
  const { viewedIds, viewFrom, standUp } = useViewedSeats(
    [...sharedIds, ...selectedIds],
    // Máy không vẽ được 3D thì không ngồi thử được, chỉ so sánh được bằng bảng số.
    canDraw3D || link.viewedIds.length === 2 ? link.viewedIds : [],
  )
  const [hoveredSeat, setHoveredSeat] = useState<Seat | null>(null)
  /** Vì sao cú bấm vừa rồi không chọn được ghế. */
  const [refusal, setRefusal] = useState<string | null>(null)
  /** Tô ghế theo gì. `null` là người dùng chưa bấm nút nào. */
  const [chosenTint, setChosenTint] = useState<Tint | null>(null)
  const [overviewRequests, setOverviewRequests] = useState(0)

  const seatsById = useMemo(() => new Map(layout.seats.map((seat) => [seat.id, seat])), [layout])
  const selectedSeats = useMemo(
    () => selectedIds.flatMap((id) => seatsById.get(id) ?? []),
    [selectedIds, seatsById],
  )
  const sharedSeats = useMemo(
    () => sharedIds.flatMap((id) => seatsById.get(id) ?? []),
    [sharedIds, seatsById],
  )
  /** Ngồi thử và so sánh được các ghế này. */
  const listedSeats = [...sharedSeats, ...selectedSeats]
  const viewedSeats = useMemo(
    () => viewedIds.flatMap((id) => seatsById.get(id) ?? []),
    [viewedIds, seatsById],
  )
  const isSeated = viewedSeats.length > 0
  const leftFrameRef = useRef<HTMLDivElement>(null)
  const rightFrameRef = useRef<HTMLDivElement>(null)
  const zoomRef = useRef<ZoomSeat>(null)
  const comparedSeats = useMemo(() => {
    const [left, right] = viewedSeats
    return left && right ? ([left, right] as const) : undefined
  }, [viewedSeats])
  /** Ghế đang ngồi thử. So sánh hai ghế thì không tính là ngồi ở ghế nào. */
  const viewedSeat = comparedSeats ? null : (viewedSeats[0] ?? null)
  /** Ngồi thử và so sánh luôn là 3D. Đứng dậy thì về lại sơ đồ nếu trước đó đang xem sơ đồ. */
  const showsMap = mode === '2d' && !isSeated
  // Mở bằng sơ đồ thì chưa tải 3D. Đã dựng 3D rồi thì giữ lại, để không mất góc đang xem.
  const needs3D = canDraw3D && !showsMap
  const [has3D, setHas3D] = useState(needs3D)
  if (needs3D && !has3D) setHas3D(true)

  const prices = sale?.prices ?? study?.prices
  const byPrice = useMemo(() => prices && seatPrices(layout, prices), [layout, prices])
  const priceColor = useCallback((seat: Seat) => byPrice?.colorOf(seat.id), [byPrice])
  // Sơ đồ mở ra là thấy ngay khu nào giá bao nhiêu. Phòng 3D thì để màu vải thật.
  const tint = chosenTint ?? (showsMap && byPrice ? 'price' : 'fabric')
  const showsScores = tint === 'score'
  const tintOf = { fabric: undefined, price: priceColor, score: scoreColor }[tint]

  const pageRef = useRef<HTMLElement>(null)
  const advisorRef = useRef<HTMLDialogElement>(null)
  /** Nút vừa bấm sắp biến mất thì người dùng bàn phím đi tiếp từ phần tử này. */
  const nextFocusRef = useRef<string | null>(null)
  const focusedRef = useRef<{ element: Element; isInComparison: boolean } | null>(null)
  /** Không còn ghế nào để bấm thì bàn phím về sơ đồ, hoặc về nút đổi cách xem. */
  const emptyFocus =
    mode === '2d' ? '.map-seat[tabindex="0"]' : '.view-switch [aria-pressed="false"]'
  useLayoutEffect(() => {
    // Nút cũng có thể tự biến mất, ví dụ hết giờ giữ hay ghế bị người khác lấy.
    const lost = focusedRef.current?.element.isConnected === false ? focusedRef.current : null
    let next = nextFocusRef.current ?? (lost ? '.venue-actions button' : null)
    // Đang ở phần so sánh thì đừng nhảy tới nút giữ ghế, kẻo bấm Enter lần nữa là giữ ghế luôn.
    if (!nextFocusRef.current && lost?.isInComparison) {
      if (comparedSeats) next = '.compare-facts'
      else if (listedSeats.length > 1) next = '.compare-button'
      else next = listedSeats.length === 1 ? '.seat-strip button' : emptyFocus
    }
    nextFocusRef.current = null
    if (next && document.activeElement === document.body) {
      pageRef.current?.querySelector<HTMLElement | SVGElement>(next)?.focus()
    }
  })
  /** Ghế đang được giải thích điểm: ghế đang ngồi, không thì ghế vừa chọn sau cùng. */
  const scoredSeat = comparedSeats ? undefined : (viewedSeat ?? selectedSeats.at(-1))

  const priceOf = (seat: Seat) => prices?.get(seat.id)

  function leaveSeat() {
    setRefusal(null)
    nextFocusRef.current = viewedSeat ? `[data-view="${viewedSeat.id}"]` : '.compare-button'
    standUp()
  }

  const leaveSeatRef = useRef(leaveSeat)
  useEffect(() => {
    leaveSeatRef.current = leaveSeat
  })
  useEffect(() => {
    if (!isSeated) return
    const leaveOnEscape = (event: KeyboardEvent) => {
      // Đang mở hộp tư vấn thì Esc chỉ đóng hộp đó.
      if (event.key !== 'Escape' || advisorRef.current?.open) return
      leaveSeatRef.current()
    }
    window.addEventListener('keydown', leaveOnEscape)
    return () => window.removeEventListener('keydown', leaveOnEscape)
  }, [isSeated])

  const maxSeats = sale?.maxSeats ?? MAX_SELECTED_SEATS

  function whyNot(seat: Seat): string | null {
    if (sale?.hasEnded) return 'Suất này đã ngừng bán nên không chọn ghế được.'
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
    nextFocusRef.current = neighbor === undefined ? emptyFocus : `[data-remove="${neighbor}"]`
    toggle(seat)
  }

  const freeSharedSeats = sharedSeats.filter((seat) => !sale?.taken.has(seat.id))

  function pickShared() {
    const next = [...selectedIds, ...freeSharedSeats.map((seat) => seat.id)]
    if (next.length > maxSeats) {
      setRefusal(
        `Chỉ chọn được tối đa ${maxSeats} ghế. Bỏ bớt ghế đang chọn để lấy ghế bạn bè gửi.`,
      )
      return
    }
    // Nút này sắp biến mất.
    nextFocusRef.current = '.selected-seats button'
    setRefusal(null)
    onSelect(next)
  }

  function hover(seat: Seat | null) {
    if (seat && seat !== hoveredSeat) setRefusal(null)
    setHoveredSeat(seat)
  }

  function view(seat: Seat) {
    setHoveredSeat(null)
    setRefusal(null)
    // Bấm lại nút của ghế đang ngồi thì đứng dậy.
    if (seat === viewedSeat) {
      standUp()
      return
    }
    study?.onLook()
    viewFrom(seat.id)
  }

  function toggleComparison() {
    setHoveredSeat(null)
    setRefusal(null)
    if (comparedSeats) {
      standUp()
      return
    }
    // Đang ngồi ở ghế nào thì so ghế đó với ghế chọn gần nhất, không thì so hai ghế chọn sau cùng.
    const second = viewedSeat ?? listedSeats.at(-1)
    const first = listedSeats.filter((seat) => seat !== second).at(-1)
    const [left, right] = listedSeats.filter((seat) => seat === first || seat === second)
    if (!left || !right) return
    study?.onLook()
    viewFrom(left.id, right.id)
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
    if (canDraw3D) viewFrom(middle.id)
    // Máy không vẽ được 3D thì chỉ có sơ đồ, đang phóng to thì phải kéo tới chỗ vừa chọn.
    if (!canDraw3D) {
      pageRef.current
        ?.querySelector(`[data-seat="${middle.id}"]`)
        ?.scrollIntoView({ block: 'center', inline: 'center' })
    }
  }

  function switchMode(next: ViewMode) {
    if (next === mode) return
    setHoveredSeat(null)
    setRefusal(null)
    setPreferredMode(next)
    saveViewMode(next)
  }

  /** Bấm lại nút đang bật thì ghế về màu vải thật. */
  const toggleTint = (next: Tint) => setChosenTint(tint === next ? 'fabric' : next)

  function hint(): string {
    if (refusal) return refusal
    if (comparedSeats) {
      return canDraw3D ? 'Kéo trong từng hình để nhìn quanh.' : 'Bấm × để bỏ một ghế.'
    }
    if (viewedSeat) {
      const zoomHint = isTouch
        ? 'Phóng to thì gần cỡ ngoài đời hơn.'
        : 'Lăn chuột để phóng to, gần cỡ ngoài đời hơn.'
      return `${seatName(viewedSeat)}. Kéo để nhìn quanh. ${zoomHint}`
    }
    if (hoveredSeat) {
      const status = sale?.taken.get(hoveredSeat.id)
      if (status) return `${seatName(hoveredSeat)}: ${TAKEN_SEATS[status].label}`
      const price = priceOf(hoveredSeat)
      const text = `${seatName(hoveredSeat)}: ${hoveredSeat.view.score} điểm`
      return price === undefined ? text : `${text}, ${formatMoney(price)}`
    }
    // Giữ được ghế rồi thì việc tiếp theo là trả tiền, nút nằm ngay bên cạnh.
    if (sale?.isHoldingSelection) return ''
    if (selectedSeats.length === 1 && sharedSeats.length === 0 && !isClosed && !study) {
      return 'Đang phân vân? Chọn thêm một ghế bất kỳ rồi so sánh góc nhìn của hai ghế.'
    }
    if (showsMap) {
      return isTouch
        ? 'Chạm vào ghế để chọn. Ghế còn nhỏ thì chạm lần đầu để phóng to.'
        : 'Bấm vào ghế để chọn. Lăn chuột để phóng to, kéo để dời. Bàn phím: mũi tên và phím cách.'
    }
    return isTouch
      ? 'Chạm vào ghế để chọn. Kéo để xoay, hai ngón để phóng to và dời phòng.'
      : 'Bấm vào ghế để chọn. Kéo để xoay, lăn chuột để phóng to.'
  }

  const isClosed = sale?.hasEnded ?? false
  const canPick = hoveredSeat && !isClosed && !sale?.taken.has(hoveredSeat.id)
  const sceneClass = isSeated ? ' is-seated' : canPick ? ' is-hovering' : ''
  const freeColor = tint === 'fabric' ? FABRIC_COLORS[layout.sections[0]!.seatType] : undefined
  return (
    <main
      ref={pageRef}
      className={`venue${showsMap ? ' is-map' : ''}${isSeated ? ' is-seated' : ''}${comparedSeats ? ' is-comparing' : ''}`}
      onFocus={({ target }) => {
        // Nhớ ngay lúc này: phần tử đã bị gỡ ra thì không tra được nó từng nằm ở đâu.
        focusedRef.current = {
          element: target,
          isInComparison: target.closest('.compare') !== null,
        }
      }}
      onBlur={() => (focusedRef.current = null)}
    >
      {has3D && (
        <div
          className={`venue-scene${sceneClass}`}
          // Chỉ ẩn chứ không gỡ ra: đứng yên thì cảnh 3D không vẽ lại nên không tốn máy.
          style={{ visibility: showsMap ? 'hidden' : 'visible' }}
          // Đang so sánh thì mỗi khung có lời mô tả riêng, cả phòng không còn hiện ra nữa.
          aria-hidden={comparedSeats !== undefined}
          role="img"
          aria-label={`Mô hình 3D của ${layout.name}`}
        >
          <Suspense fallback={<span className="is-building" />}>
            <VenueScene
              layout={layout}
              selectedSeats={selectedSeats}
              sharedSeats={sharedSeats}
              taken={sale?.taken}
              // Đang ẩn sau sơ đồ thì khỏi tô lại cả phòng theo từng ghế con trỏ đi qua.
              hoveredSeat={showsMap ? null : hoveredSeat}
              viewedSeat={viewedSeat}
              comparedSeats={comparedSeats}
              leftFrameRef={leftFrameRef}
              rightFrameRef={rightFrameRef}
              tintOf={showsMap || isSeated ? undefined : tintOf}
              overviewRequests={overviewRequests}
              zoomRef={zoomRef}
              onHover={hover}
              onToggle={toggle}
              onDrawn={study?.onReady}
            />
          </Suspense>
        </div>
      )}
      <div className="venue-side">
        <header className="venue-header">
          {study ? (
            <button type="button" className="study-stop" onClick={study.onStop}>
              Dừng thử
            </button>
          ) : (
            <BackLink to={sale ? `/events/${sale.session.eventId}` : '/'} className="venue-back">
              <span aria-hidden="true">←</span>
              <span className="venue-back-text">{sale ? 'Đổi suất' : 'Về trang chủ'}</span>
            </BackLink>
          )}
          <div>
            <h1>{study?.prompt ?? sale?.session.title ?? layout.name}</h1>
            {!study && (
              <p>
                {sale ? `${formatWhen(sale.session.startsAt)}, ${layout.name}` : summary(layout)}
              </p>
            )}
            {isClosed && <p className="venue-closed">Suất này đã ngừng bán.</p>}
            {sale?.session.opensAt && sale.opensAt !== null && (
              <p className="venue-closed">Mở bán lúc {formatOpening(sale.session.opensAt)}</p>
            )}
            {!canDraw3D && <p>Trình duyệt này không vẽ được 3D nên chỉ có sơ đồ.</p>}
          </div>
        </header>
        {tint === 'price' && byPrice && !isSeated && <PriceLegend tiers={byPrice.tiers} />}
        {showsScores && !isSeated && <ScoreLegend />}
        {scoredSeat && (
          <SeatScore seat={scoredSeat} price={priceOf(scoredSeat)} isSeated={isSeated} />
        )}
      </div>
      <div className="venue-tools">
        {!isSeated && canDraw3D && !study && (
          <div className="view-switch" role="group" aria-label="Cách xem phòng">
            <button type="button" aria-pressed={!showsMap} onClick={() => switchMode('3d')}>
              Phòng 3D
            </button>
            <button type="button" aria-pressed={showsMap} onClick={() => switchMode('2d')}>
              Sơ đồ 2D
            </button>
          </div>
        )}
        {sale && !isClosed && (
          <button type="button" onClick={() => advisorRef.current?.showModal()}>
            Tư vấn ghế
          </button>
        )}
        {!isSeated && (
          <>
            {byPrice && (
              <button
                type="button"
                aria-pressed={tint === 'price'}
                onClick={() => toggleTint('price')}
              >
                Tô màu theo giá
              </button>
            )}
            <button type="button" aria-pressed={showsScores} onClick={() => toggleTint('score')}>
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
      {viewedSeat && (
        <ZoomButtons
          className="seat-zoom"
          label="Phóng to, thu nhỏ góc nhìn"
          onZoom={(factor) => zoomRef.current?.(factor)}
        />
      )}
      {mode === '2d' && (
        // Ngồi thử thì ẩn, để lúc đứng dậy vẫn đúng chỗ đang phóng to.
        <div className="venue-map" hidden={isSeated}>
          <SeatMap
            layout={layout}
            prices={prices}
            taken={sale?.taken}
            isClosed={isClosed}
            selectedIds={selectedIds}
            sharedIds={sharedIds}
            tintOf={tintOf}
            showsScores={showsScores}
            onHover={hover}
            onToggle={toggle}
          />
        </div>
      )}
      {comparedSeats && (
        <SeatComparison
          layout={layout}
          seats={comparedSeats}
          choices={listedSeats}
          prices={
            prices && [prices.get(comparedSeats[0].id) ?? 0, prices.get(comparedSeats[1].id) ?? 0]
          }
          canDraw3D={canDraw3D}
          leftFrameRef={leftFrameRef}
          rightFrameRef={rightFrameRef}
          onChange={([left, right]) => viewFrom(left.id, right.id)}
        />
      )}
      <footer className={listedSeats.length > 0 ? 'venue-footer has-seats' : 'venue-footer'}>
        {sale && <SaleNotice sale={sale} />}
        <div className="dock-seats">
          {listedSeats.length > 0 && (
            <div className="seat-strip">
              <SelectedSeats
                seats={selectedSeats}
                viewedSeatId={viewedSeat?.id ?? null}
                onView={canSit ? view : undefined}
                onRemove={remove}
              />
              {sharedSeats.length > 0 && (
                <SharedSeats
                  seats={sharedSeats}
                  taken={sale?.taken}
                  viewedSeatId={viewedSeat?.id ?? null}
                  onView={canSit ? view : undefined}
                  onPick={!isClosed && freeSharedSeats.length > 0 ? pickShared : undefined}
                  freeCount={freeSharedSeats.length}
                />
              )}
            </div>
          )}
          {listedSeats.length > 1 && (canSit || !study) && (
            <button
              type="button"
              className="compare-button"
              aria-pressed={comparedSeats !== undefined}
              onClick={toggleComparison}
            >
              So sánh <span>góc nhìn</span>
            </button>
          )}
          {sale && selectedSeats.length > 0 && (
            <ShareButton
              title={sale.session.title}
              url={seatLink(sale.session.id, { seatIds: selectedIds, viewedIds })}
              isTouch={isTouch}
              onRefuse={setRefusal}
            />
          )}
          {listedSeats.length === 0 && <p className="no-seats">Chưa chọn ghế nào.</p>}
          {!isSeated && <SeatStatusLegend freeColor={freeColor} isOnSale={sale !== undefined} />}
        </div>
        <div className="dock-hint">
          {/* Trong sơ đồ, trình đọc màn hình đã đọc tên từng ghế, đọc thêm ở đây là hai lần. */}
          <p
            role="status"
            aria-live={showsMap ? 'off' : 'polite'}
            className={refusal ? 'is-refusal' : undefined}
          >
            {hint()}
          </p>
          {showsMap && refusal && (
            <p role="alert" className="visually-hidden">
              {refusal}
            </p>
          )}
          {isSeated && (
            <button type="button" onClick={leaveSeat}>
              {mode === '2d' ? 'Về sơ đồ' : 'Về toàn cảnh'}
              {!isTouch && ' (Esc)'}
            </button>
          )}
        </div>
        {sale && (
          <div className="dock-order">
            <p aria-live="polite">{saleSummary(sale)}</p>
            <HoldStatus sale={sale} />
          </div>
        )}
        {sale && (
          <div className="venue-actions">
            <HoldButton sale={sale} onRefuse={setRefusal} />
          </div>
        )}
        {study && (
          <>
            <div className="dock-order">
              <p aria-live="polite">{priceSummary(study.prices, selectedIds)}</p>
            </div>
            <div className="venue-actions">
              <button
                type="button"
                className="primary"
                onClick={() => setRefusal(study.onFinish())}
              >
                {study.finishLabel}
              </button>
            </div>
          </>
        )}
      </footer>
      {sale && !isClosed && (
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
