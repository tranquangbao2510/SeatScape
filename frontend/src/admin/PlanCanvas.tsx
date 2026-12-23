import { lazy, Suspense, useMemo, useState } from 'react'
import { hasWebGL } from '../venue/hasWebGL'
import { SeatMap } from '../venue/map/SeatMap'
import { seatName } from '../venue/seatSelection'
import type { TakenStatus } from '../venue/takenSeats'
import { scoreColor } from '../venue/seatView'
import type { Seat } from '../venue/venueLayout'
import type { PlanPreview } from './plan'

const VenueScene = lazy(() => import('../venue/scene/VenueScene'))

type Props = {
  preview: PlanPreview
  name: string
  /** Người dùng vừa bấm vào ghế của khu này. */
  onPickZone: (section: string) => void
}

/** Hình sơ đồ đang chỉnh, 2D hoặc 3D. Bấm một ghế thì xem điểm và ngồi thử được. */
export function PlanCanvas({ preview, name, onPickZone }: Props) {
  const { layout, held, sold } = preview
  const [canDraw3D] = useState(hasWebGL)
  const [is3D, setIs3D] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [isSeated, setIsSeated] = useState(false)
  const [hovered, setHovered] = useState<Seat | null>(null)
  const [showsScores, setShowsScores] = useState(false)
  const [overviewRequests, setOverviewRequests] = useState(0)

  const taken = useMemo(
    () =>
      new Map<number, TakenStatus>([
        ...held.map((id) => [id, 'HELD'] as const),
        ...sold.map((id) => [id, 'SOLD'] as const),
      ]),
    [held, sold],
  )
  // Nhớ theo tên, vì ghế mới đổi id sau mỗi lần dựng lại.
  const seat = useMemo(
    () => layout.seats.find((it) => seatName(it) === picked) ?? null,
    [layout, picked],
  )
  const selectedSeats = useMemo(() => (seat ? [seat] : []), [seat])
  if (isSeated && !seat) setIsSeated(false)

  function pick(next: Seat) {
    setPicked(seatName(next))
    onPickZone(next.section)
  }
  const shown = hovered && layout.seats.includes(hovered) ? hovered : seat
  return (
    <div className="plan-canvas">
      <div className="plan-drawing">
        {is3D ? (
          <div className="venue-scene" role="img" aria-label={`Mô hình 3D của ${name}`}>
            <Suspense fallback={<p className="notice">Đang dựng sân 3D…</p>}>
              <VenueScene
                layout={layout}
                selectedSeats={selectedSeats}
                taken={taken}
                hoveredSeat={shown === hovered ? hovered : null}
                viewedSeat={isSeated ? seat : null}
                tintOf={showsScores && !isSeated ? scoreColor : undefined}
                overviewRequests={overviewRequests}
                onHover={setHovered}
                onToggle={pick}
              />
            </Suspense>
          </div>
        ) : (
          <SeatMap
            layout={layout}
            taken={taken}
            selectedIds={seat ? [seat.id] : []}
            tintOf={showsScores ? scoreColor : undefined}
            showsScores={showsScores}
            onHover={setHovered}
            onToggle={pick}
          />
        )}
      </div>
      <p>
        {shown
          ? `${seatName(shown)}: ${shown.view.score} điểm`
          : 'Bấm vào một ghế để xem điểm và ngồi thử.'}
      </p>
      <div className="plan-actions">
        {canDraw3D && (
          <button
            type="button"
            onClick={() => {
              setIs3D(!is3D)
              setIsSeated(false)
            }}
          >
            {is3D ? 'Sơ đồ 2D' : 'Xem 3D'}
          </button>
        )}
        {canDraw3D && seat && (
          <button
            type="button"
            onClick={() => {
              setIs3D(true)
              setIsSeated(!isSeated)
            }}
          >
            {isSeated ? 'Đứng dậy' : `Ngồi thử ${seat.row}${seat.number}`}
          </button>
        )}
        {is3D && !isSeated && (
          <button type="button" onClick={() => setOverviewRequests((n) => n + 1)}>
            Về góc ban đầu
          </button>
        )}
        <button
          type="button"
          aria-pressed={showsScores}
          onClick={() => setShowsScores(!showsScores)}
        >
          Tô màu theo điểm
        </button>
      </div>
    </div>
  )
}
