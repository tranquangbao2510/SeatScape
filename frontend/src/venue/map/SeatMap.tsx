import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { formatMoney } from '../../format'
import { prefersStill } from '../../motion'
import { seatName } from '../seatSelection'
import { SELECTED_SEAT, TAKEN_SEATS, type TakenStatus } from '../takenSeats'
import { FABRIC_COLORS, type Seat, type VenueLayout } from '../venueLayout'
import {
  frontArea,
  mapBounds,
  mapRows,
  rowLabels,
  SECTION_FONT,
  sectionLabels,
} from './mapGeometry'
import { seatAfterKey } from './seatNavigation'

/** Cỡ ghế trên sơ đồ, tính bằng mét như mọi toạ độ khác. */
const SEAT = { width: 0.5, height: 0.56, radius: 0.1 }
/** Từ mức này trở lên (pixel mỗi mét) thì chữ trong ghế mới đọc được. */
const READABLE_SCALE = 34
/** Ngón tay cần ghế to cỡ này. Nhỏ hơn thì chạm lần đầu chỉ phóng to, chưa chọn ghế nào. */
const TOUCH_SCALE = 24
const MAX_SCALE = 72
const ZOOM_STEP = 1.6
/** Kéo xa hơn số pixel này là dời sơ đồ, không phải bấm ghế. */
const MAX_CLICK_TRAVEL = 8
/** Bấm nút hay chạm để phóng to thì hình lướt tới cỡ mới. Lăn chuột đã đi từng nấc nhỏ nên không cần. */
const GLIDE: KeyframeAnimationOptions = {
  duration: 220,
  easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
}

type Props = {
  layout: VenueLayout
  /** Bỏ trống khi chỉ xem phòng. */
  prices?: ReadonlyMap<number, number>
  taken?: ReadonlyMap<number, TakenStatus>
  /** Đã ngừng bán: xem được, không chọn được. */
  isClosed?: boolean
  selectedIds: readonly number[]
  /** Tô màu ghế theo giá hay theo điểm. Bỏ trống thì ghế có màu vải thật. */
  tintOf?: (seat: Seat) => string | undefined
  /** Ghi điểm trong ghế thay cho số ghế. */
  showsScores: boolean
  /** Ghế đang được chỉ tới, bằng chuột hoặc bằng bàn phím. */
  onHover: (seat: Seat | null) => void
  onToggle: (seat: Seat) => void
}

type Point = { x: number; y: number }

type Anchor = {
  /** Phần của hình, từ 0 đến 1. */
  share: Point
  /** Chỗ trên trang. */
  at: Point
  /** Khung đang cuộn tới đâu, để biết từ đó tới giờ người dùng có dời sơ đồ không. */
  scroll: Point
  isPending: boolean
  /** Khung hình đang thấy trước khi phóng, để lướt từ đó tới cỡ mới. */
  glideFrom: DOMRect | null
}

export function SeatMap({
  layout,
  prices,
  taken,
  isClosed = false,
  selectedIds,
  tintOf,
  showsScores,
  onHover,
  onToggle,
}: Props) {
  const { rows, labels, sections, bounds, front, seatsById, fabrics } = useMemo(() => {
    const rows = mapRows(layout)
    const labels = rowLabels(rows)
    const sections = sectionLabels(rows)
    return {
      rows,
      labels,
      sections,
      bounds: mapBounds(layout, [...labels, ...sections]),
      front: frontArea(layout),
      seatsById: new Map(layout.seats.map((seat) => [seat.id, seat])),
      fabrics: new Map(layout.sections.map((it) => [it.code, FABRIC_COLORS[it.seatType]])),
    }
  }, [layout])

  const scrollerRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [frame, setFrame] = useState({ width: 0, height: 0 })
  const [zoom, setZoom] = useState(1)
  /** Chỗ trên sơ đồ phải đứng yên dưới con trỏ khi phóng to. */
  const anchorRef = useRef<Anchor | null>(null)
  const glideRef = useRef<Animation | null>(null)
  const dragRef = useRef<(Point & { isMoving: boolean }) | null>(null)
  /** Cả sơ đồ chỉ là một điểm dừng của phím Tab: ghế này. Phím mũi tên đi tiếp từ đây. */
  const [lastId, setCurrentId] = useState(() => selectedIds.at(-1))
  // Ban tổ chức đang chỉnh sơ đồ thì ghế đó có thể vừa mất.
  const currentId = lastId !== undefined && seatsById.has(lastId) ? lastId : layout.seats[0]?.id

  const fitScale = Math.min(frame.width / bounds.width, frame.height / bounds.height)
  const maxZoom = Math.max(1, MAX_SCALE / fitScale)
  // Khung vừa đổi cỡ thì mức phóng cũ có thể đã quá giới hạn.
  const scale = fitScale * Math.min(zoom, maxZoom)

  // Phóng to rồi thì chừa nửa khung trống mỗi bên. Không có nó thì chỗ gần mép không đứng yên dưới
  // con trỏ được, vì khung hết đường cuộn.
  const slack = zoom > 1 ? `${frame.height / 2}px ${frame.width / 2}px` : 0

  useLayoutEffect(() => {
    const scroller = scrollerRef.current!
    const measure = () => {
      // Tính cả chỗ của thanh cuộn, để nó hiện ra hay mất đi thì sơ đồ không đổi cỡ theo.
      const { width, height } = scroller.getBoundingClientRect()
      // Đang ẩn thì cỡ là 0, giữ cỡ cũ để lúc hiện lại vẫn đúng chỗ đang xem.
      if (width > 0 && height > 0) setFrame({ width, height })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [])

  function zoomBy(factor: number, { at, glides }: { at?: Point; glides: boolean }) {
    const scroller = scrollerRef.current!
    const shown = svgRef.current!.getBoundingClientRect()
    // Đang lướt dở thì bỏ, để đo được cỡ và chỗ thật.
    glideRef.current?.cancel()
    const box = svgRef.current!.getBoundingClientRect()
    const view = scroller.getBoundingClientRect()
    const point = at ?? { x: view.left + view.width / 2, y: view.top + view.height / 2 }
    const last = anchorRef.current
    // Trình duyệt làm tròn chỗ cuộn, nên lăn nhiều nấc ở một chỗ thì vẫn dùng điểm neo đầu tiên,
    // không thì sai số cộng dồn lại.
    const isSameSpot =
      last?.at.x === point.x &&
      last.at.y === point.y &&
      last.scroll.x === scroller.scrollLeft &&
      last.scroll.y === scroller.scrollTop
    anchorRef.current = {
      at: point,
      share: isSameSpot
        ? last.share
        : { x: (point.x - box.left) / box.width, y: (point.y - box.top) / box.height },
      scroll: { x: scroller.scrollLeft, y: scroller.scrollTop },
      isPending: true,
      glideFrom: glides ? shown : null,
    }
    // Lăn nhanh thì nhiều nấc tới trước khi kịp vẽ lại, nấc nào cũng phải được tính.
    setZoom((z) => Math.min(maxZoom, Math.max(1, Math.min(z, maxZoom) * factor)))
  }

  useLayoutEffect(() => {
    const anchor = anchorRef.current
    const scroller = scrollerRef.current!
    if (!anchor?.isPending) return
    anchor.isPending = false
    // Đã phóng hết cỡ thì lần bấm đó không đổi gì, rồi người dùng dời đi: đừng kéo họ về chỗ cũ.
    const { x, y } = anchor.scroll
    if (x !== scroller.scrollLeft || y !== scroller.scrollTop) return
    const box = svgRef.current!.getBoundingClientRect()
    scroller.scrollLeft += box.left + anchor.share.x * box.width - anchor.at.x
    scroller.scrollTop += box.top + anchor.share.y * box.height - anchor.at.y
    anchor.scroll = { x: scroller.scrollLeft, y: scroller.scrollTop }

    const from = anchor.glideFrom
    if (!from?.width || prefersStill()) return
    const to = svgRef.current!.getBoundingClientRect()
    const [dx, dy] = [from.left - to.left, from.top - to.top]
    const start = `translate(${dx}px, ${dy}px) scale(${from.width / to.width})`
    glideRef.current = svgRef.current!.animate(
      [
        { transformOrigin: '0 0', transform: start },
        { transformOrigin: '0 0', transform: 'none' },
      ],
      GLIDE,
    )
  }, [scale])

  const zoomByWheel = (event: WheelEvent) => {
    // Đã thu nhỏ hết cỡ mà còn lăn xuống thì để trang cuộn.
    if (zoom === 1 && event.deltaY > 0) return
    event.preventDefault()
    // Firefox tính theo dòng, trình duyệt khác tính theo pixel.
    const pixels = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 33 : event.deltaY
    zoomBy(Math.exp(-pixels * 0.002), {
      at: { x: event.clientX, y: event.clientY },
      glides: false,
    })
  }
  const zoomByWheelRef = useRef(zoomByWheel)
  useEffect(() => {
    zoomByWheelRef.current = zoomByWheel
  })
  useEffect(() => {
    const scroller = scrollerRef.current!
    // React gắn sự kiện lăn chuột ở dạng không chặn được cuộn trang, nên phải tự gắn.
    const onWheel = (event: WheelEvent) => zoomByWheelRef.current(event)
    scroller.addEventListener('wheel', onWheel, { passive: false })
    return () => scroller.removeEventListener('wheel', onWheel)
  }, [])

  const seatOf = (target: EventTarget) => {
    const id = target instanceof Element && target.closest('[data-seat]')?.getAttribute('data-seat')
    return id ? (seatsById.get(Number(id)) ?? null) : null
  }

  function click(event: MouseEvent<SVGSVGElement>) {
    const isTouch = (event.nativeEvent as globalThis.PointerEvent).pointerType === 'touch'
    if (isTouch && scale < TOUCH_SCALE) {
      zoomBy((TOUCH_SCALE * 1.25) / scale, {
        at: { x: event.clientX, y: event.clientY },
        glides: true,
      })
      return
    }
    const seat = seatOf(event.target)
    if (seat) onToggle(seat)
  }

  function press(event: KeyboardEvent<SVGSVGElement>) {
    const seat = seatOf(event.target)
    if (!seat || event.altKey || event.metaKey) return
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      // Chuột có thể đang trỏ ghế khác, dòng chữ phải nói về ghế mà bàn phím đang chọn.
      onHover(seat)
      // Giữ phím thì chỉ tính một lần, không chọn rồi bỏ liên tục.
      if (!event.repeat) onToggle(seat)
      return
    }
    const next = seatAfterKey(rows, seat, event)
    if (!next) return
    event.preventDefault()
    onHover(next)
    // Ghế nằm ngoài khung thì trình duyệt tự cuộn tới.
    svgRef.current!.querySelector<SVGGElement>(`[data-seat="${next.id}"]`)?.focus()
  }

  function focusSeat(target: Element) {
    const seat = seatOf(target)
    if (!seat) return
    setCurrentId(seat.id)
    onHover(seat)
  }

  function startDrag(event: PointerEvent) {
    // Ngón tay thì trình duyệt tự cuộn.
    if (event.pointerType !== 'mouse' || event.button !== 0) return
    dragRef.current = { x: event.clientX, y: event.clientY, isMoving: false }
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const last = dragRef.current
    if (!last) return
    // Thả chuột ở ngoài trước khi kịp giữ con trỏ thì không có pointerup.
    if (event.buttons === 0) {
      dragRef.current = null
      return
    }
    const [dx, dy] = [event.clientX - last.x, event.clientY - last.y]
    if (!last.isMoving && Math.hypot(dx, dy) <= MAX_CLICK_TRAVEL) return
    // Giữ con trỏ thì cú bấm lúc thả chuột thuộc về khung, không thuộc về ghế nào.
    if (!last.isMoving) event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { x: event.clientX, y: event.clientY, isMoving: true }
    event.currentTarget.scrollBy(-dx, -dy)
  }

  const endDrag = () => {
    dragRef.current = null
  }

  return (
    <div className="seat-map">
      <div
        ref={scrollerRef}
        className="seat-map-scroller"
        // Khung cuộn được thì trình duyệt cho Tab dừng ở đây. Đi bằng bàn phím thì đã có ghế.
        tabIndex={-1}
        onPointerDown={startDrag}
        onPointerMove={drag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        // Ra khỏi khung khi chưa kịp kéo thì không nhận được lúc thả chuột nữa.
        onPointerLeave={() => {
          if (!dragRef.current?.isMoving) endDrag()
        }}
      >
        <div className="seat-map-sheet" style={{ padding: slack }}>
          <svg
            ref={svgRef}
            role="grid"
            aria-label={`Sơ đồ ghế ${layout.name}`}
            aria-multiselectable="true"
            aria-describedby="seat-map-help"
            width={bounds.width * scale || 0}
            height={bounds.height * scale || 0}
            viewBox={`${bounds.left} ${bounds.top} ${bounds.width} ${bounds.height}`}
            onClick={click}
            onKeyDown={press}
            onFocus={(event) => focusSeat(event.target)}
            onBlur={() => onHover(null)}
            onPointerOver={(event) => {
              // Ngón tay thì không có rê: tên ghế hiện khi chạm, nhờ onFocus.
              if (event.pointerType !== 'touch' && event.buttons === 0) {
                onHover(seatOf(event.target))
              }
            }}
            onPointerLeave={(event) => {
              if (event.pointerType !== 'touch') onHover(null)
            }}
          >
            <g aria-hidden="true" className="map-front">
              <rect
                x={front.left}
                y={front.top}
                width={front.width}
                height={front.height}
                rx={0.2}
              />
              <text x={front.left + front.width / 2} y={front.top + front.height / 2}>
                {front.text}
              </text>
            </g>
            <g aria-hidden="true" className="map-labels">
              {labels.map(({ key, text, x, z }) => (
                <text key={key} x={x} y={z}>
                  {text}
                </text>
              ))}
            </g>
            <g aria-hidden="true" className="map-sections" style={{ fontSize: SECTION_FONT }}>
              {sections.map(({ key, text, x, z }) => (
                <text key={key} x={x} y={z}>
                  {text}
                </text>
              ))}
            </g>
            {rows.map((row) => (
              <g key={row.key} role="row">
                {row.seats.map((seat) => (
                  <MapSeat
                    key={seat.id}
                    seat={seat}
                    fabric={fabrics.get(seat.section)}
                    tint={tintOf?.(seat)}
                    price={prices?.get(seat.id)}
                    status={taken?.get(seat.id)}
                    isDisabled={isClosed || taken?.has(seat.id) === true}
                    isSelected={selectedIds.includes(seat.id)}
                    isCurrent={seat.id === currentId}
                    showsScores={showsScores}
                    showsText={scale >= READABLE_SCALE}
                  />
                ))}
              </g>
            ))}
          </svg>
        </div>
      </div>
      <p id="seat-map-help" hidden>
        Phím mũi tên để đi giữa các ghế, Home và End để tới đầu và cuối hàng, Page Up và Page Down
        để đi năm hàng. Phím cách để chọn hoặc bỏ chọn.
      </p>
      <div className="map-zoom" role="group" aria-label="Phóng to, thu nhỏ sơ đồ">
        <button
          type="button"
          aria-label="Phóng to"
          onClick={() => zoomBy(ZOOM_STEP, { glides: true })}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Thu nhỏ"
          onClick={() => zoomBy(1 / ZOOM_STEP, { glides: true })}
        >
          −
        </button>
      </div>
    </div>
  )
}

type SeatProps = {
  seat: Seat
  fabric?: string
  tint?: string
  price?: number
  status?: TakenStatus
  isDisabled: boolean
  isSelected: boolean
  isCurrent: boolean
  showsScores: boolean
  showsText: boolean
}

/** memo: phòng có hai nghìn ghế, rê chuột hay chọn một ghế thì chỉ ghế đó phải vẽ lại. */
const MapSeat = memo(function MapSeat({
  seat,
  fabric,
  tint,
  price,
  status,
  isDisabled,
  isSelected,
  isCurrent,
  showsScores,
  showsText,
}: SeatProps) {
  const { width, height, radius } = SEAT
  const name = `${seatName(seat)}, ${seat.view.score} điểm`
  const priced = price === undefined ? name : `${name}, ${formatMoney(price)}`
  const label = status ? `${priced}, ${TAKEN_SEATS[status].label}` : priced
  const color = status
    ? TAKEN_SEATS[status].color
    : isSelected
      ? SELECTED_SEAT.color
      : (tint ?? fabric)
  return (
    <g
      role="gridcell"
      className="map-seat"
      data-seat={seat.id}
      tabIndex={isCurrent ? 0 : -1}
      aria-selected={isSelected}
      aria-disabled={isDisabled}
      aria-label={label}
      transform={`translate(${seat.x} ${seat.z}) rotate(${-seat.yaw})`}
    >
      <rect
        x={-width / 2}
        y={-height / 2}
        width={width}
        height={height}
        rx={radius}
        style={{ fill: color }}
      />
      {/* Ghế quay theo khán đài nhưng chữ thì luôn đứng thẳng. */}
      <g aria-hidden="true" transform={`rotate(${seat.yaw})`}>
        {/* Dấu để không phải phân biệt chỉ bằng màu, thấy được cả khi ghế còn nhỏ. */}
        {status ? (
          <path className="taken-mark" d={TAKEN_SEATS[status].mark} />
        ) : isSelected ? (
          <path d={SELECTED_SEAT.mark} />
        ) : (
          showsText && (
            <text
              style={{ fill: tint && !(showsScores && seat.view.score < 60) ? '#000' : '#fff' }}
            >
              {showsScores ? seat.view.score : seat.number}
            </text>
          )
        )}
      </g>
    </g>
  )
})
