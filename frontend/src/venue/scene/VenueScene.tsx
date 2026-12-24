import { useEffect, useMemo, useRef, useState, type Ref } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import type { TakenStatus } from '../takenSeats'
import type { Seat, VenueLayout } from '../venueLayout'
import { CameraRig, type ZoomSeat } from './CameraRig'
import { eyeOf } from './look'
import { drawDistance, OVERVIEW_FOV } from './overview'
import { Room } from './Room'
import { roomSize } from './roomSize'
import { SKY } from './roomStyle'
import { SeatMarkers } from './SeatMarkers'
import { Seats } from './Seats'
import { SplitView, type SplitFrames } from './SplitView'
import { useSeatModels } from './useSeatModels'

type Props = Partial<SplitFrames> & {
  layout: VenueLayout
  selectedSeats: Seat[]
  /** Ghế bạn bè gửi mà mình chưa chọn. */
  sharedSeats?: Seat[]
  /** Ghế không chọn được. Bỏ trống khi chỉ xem phòng. */
  taken?: ReadonlyMap<number, TakenStatus>
  hoveredSeat: Seat | null
  /** Ghế đang ngồi thử, `null` là đang đứng nhìn toàn cảnh. */
  viewedSeat: Seat | null
  /** Hai ghế đang so sánh góc nhìn. Phải là mảng cố định, giống `tintOf`. */
  comparedSeats?: readonly Seat[]
  /** Tô màu ghế theo giá hay theo điểm. Phải là hàm cố định, đổi hàm là tô lại cả phòng. */
  tintOf?: (seat: Seat) => string | undefined
  /** Tăng số này lên một thì camera về góc ban đầu. */
  overviewRequests: number
  /** Để phóng to, thu nhỏ hình đang thấy từ ghế ngồi thử. */
  zoomRef?: Ref<ZoomSeat>
  onHover: (seat: Seat | null) => void
  onToggle: (seat: Seat) => void
  /** Hình đầu tiên đã vẽ xong. */
  onDrawn?: () => void
}

export default function VenueScene({
  layout,
  selectedSeats,
  sharedSeats = [],
  taken,
  hoveredSeat,
  viewedSeat,
  comparedSeats,
  leftFrameRef,
  rightFrameRef,
  tintOf,
  overviewRequests,
  zoomRef,
  onHover,
  onToggle,
  onDrawn,
}: Props) {
  const room = useMemo(() => roomSize(layout), [layout])
  const eyes = useMemo(
    () => comparedSeats?.map((seat) => eyeOf(seat, layout.eyeHeight)),
    [comparedSeats, layout],
  )
  const isStanding = viewedSeat === null && !comparedSeats
  const seatModels = useSeatModels(layout.sections)
  // Ghế có thể đã chọn sẵn từ sơ đồ 2D. Nhãn gắn vào lúc khung vẽ chưa xong thì không bao giờ hiện.
  const [isReady, setIsReady] = useState(false)
  return (
    // demand: đứng yên thì không vẽ lại, đỡ nóng máy và tốn pin.
    <Canvas
      frameloop="demand"
      dpr={[1, 2]}
      onCreated={() => setIsReady(true)}
      camera={{ fov: OVERVIEW_FOV, near: 0.1, far: drawDistance(room) }}
    >
      <color attach="background" args={[layout.outdoor ? SKY : '#0d0e16']} />
      <hemisphereLight args={['#d5daf7', '#6b5a68', 3.2]} />
      <directionalLight position={[4, 12, 14]} intensity={1.6} color="#ffe2c4" />
      <Room layout={layout} room={room} />
      <Seats
        layout={layout}
        models={seatModels}
        selectedSeats={selectedSeats}
        taken={taken}
        hoveredSeat={hoveredSeat}
        tintOf={tintOf}
        eyes={eyes}
        // Ngồi trong ghế thì kéo để nhìn quanh, không chọn ghế, tránh chạm nhầm.
        interactive={isStanding}
        onHover={onHover}
        onToggle={onToggle}
      />
      {isReady && isStanding && <SeatMarkers seats={selectedSeats} />}
      {isReady && isStanding && <SeatMarkers seats={sharedSeats} isShared />}
      <CameraRig
        layout={layout}
        room={room}
        overviewRequests={overviewRequests}
        viewedSeat={viewedSeat}
        isHidden={comparedSeats !== undefined}
        zoomRef={zoomRef}
      />
      {comparedSeats && leftFrameRef && rightFrameRef && (
        <SplitView
          layout={layout}
          room={room}
          seats={comparedSeats}
          leftFrameRef={leftFrameRef}
          rightFrameRef={rightFrameRef}
        />
      )}
      <RedrawAfterContextLoss />
      {onDrawn && <ReportFirstDraw onDrawn={onDrawn} />}
    </Canvas>
  )
}

/** Điện thoại có thể thu hồi card đồ hoạ khi chuyển app. Lúc được trả lại thì phải tự vẽ lại. */
function RedrawAfterContextLoss() {
  const canvas = useThree((three) => three.gl.domElement)
  const invalidate = useThree((three) => three.invalidate)
  useEffect(() => {
    const redraw = () => invalidate()
    canvas.addEventListener('webglcontextrestored', redraw)
    return () => canvas.removeEventListener('webglcontextrestored', redraw)
  }, [canvas, invalidate])
  return null
}

/** Hình đầu tiên lâu nhất, vì card đồ hoạ phải nhận hết ghế và ánh sáng. Vẽ xong mới báo. */
function ReportFirstDraw({ onDrawn }: { onDrawn: () => void }) {
  const hasStartedRef = useRef(false)
  useFrame(() => {
    if (hasStartedRef.current) return
    hasStartedRef.current = true
    // Lúc này sắp vẽ. Tới khung hình sau thì hình đó đã xong.
    requestAnimationFrame(() => onDrawn())
  })
  return null
}
