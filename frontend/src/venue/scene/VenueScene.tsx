import { useEffect, useMemo, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import type { TakenStatus } from '../takenSeats'
import type { Seat, VenueLayout } from '../venueLayout'
import { CameraRig } from './CameraRig'
import { drawDistance, OVERVIEW_FOV } from './overview'
import { Room } from './Room'
import { roomSize } from './roomSize'
import { SKY } from './roomStyle'
import { SeatMarkers } from './SeatMarkers'
import { Seats } from './Seats'
import { useSeatModels } from './useSeatModels'

type Props = {
  layout: VenueLayout
  selectedSeats: Seat[]
  /** Ghế không chọn được. Bỏ trống khi chỉ xem phòng. */
  taken?: ReadonlyMap<number, TakenStatus>
  hoveredSeat: Seat | null
  /** Ghế đang ngồi thử, `null` là đang đứng nhìn toàn cảnh. */
  viewedSeat: Seat | null
  /** Tô màu ghế theo giá hay theo điểm. Phải là hàm cố định, đổi hàm là tô lại cả phòng. */
  tintOf?: (seat: Seat) => string | undefined
  /** Tăng số này lên một thì camera về góc ban đầu. */
  overviewRequests: number
  onHover: (seat: Seat | null) => void
  onToggle: (seat: Seat) => void
}

export default function VenueScene({
  layout,
  selectedSeats,
  taken,
  hoveredSeat,
  viewedSeat,
  tintOf,
  overviewRequests,
  onHover,
  onToggle,
}: Props) {
  const room = useMemo(() => roomSize(layout), [layout])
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
        // Ngồi trong ghế thì kéo để nhìn quanh, không chọn ghế, tránh chạm nhầm.
        interactive={viewedSeat === null}
        onHover={onHover}
        onToggle={onToggle}
      />
      {isReady && viewedSeat === null && <SeatMarkers seats={selectedSeats} />}
      <CameraRig
        layout={layout}
        room={room}
        overviewRequests={overviewRequests}
        viewedSeat={viewedSeat}
      />
      <RedrawAfterContextLoss />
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
