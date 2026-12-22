import { useEffect, useLayoutEffect, useMemo, useRef, type ComponentRef } from 'react'
import { OrbitControls } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import type { Tier, VenueLayout } from '../venueLayout'
import { CinemaRoom } from './CinemaRoom'
import { lowestCameraAngle, roomSize, type RoomSize } from './roomSize'
import { Seats } from './Seats'
import { useSeatModel } from './useSeatModel'

/** Hướng nhìn ban đầu: từ phía sau, bên phải và trên cao, nhìn về màn hình. */
const OVERVIEW_DIRECTION = new Vector3(0.5, 0.75, 1).normalize()

type Props = {
  layout: VenueLayout
  /** Tăng số này lên một thì camera về góc ban đầu. */
  overviewRequests: number
}

export default function VenueScene({ layout, overviewRequests }: Props) {
  const room = useMemo(() => roomSize(layout), [layout])
  const seatModel = useSeatModel()
  return (
    // demand: đứng yên thì không vẽ lại, đỡ nóng máy và tốn pin.
    <Canvas frameloop="demand" dpr={[1, 2]} camera={{ fov: 45, near: 0.1, far: 300 }}>
      <color attach="background" args={['#0d0e16']} />
      <hemisphereLight args={['#d5daf7', '#6b5a68', 3.2]} />
      <directionalLight position={[4, 12, 14]} intensity={1.6} color="#ffe2c4" />
      <CinemaRoom layout={layout} room={room} />
      <Seats seats={layout.seats} model={seatModel} />
      <OverviewControls room={room} tiers={layout.tiers} requests={overviewRequests} />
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

type OverviewControlsProps = { room: RoomSize; tiers: Tier[]; requests: number }

function OverviewControls({ room, tiers, requests }: OverviewControlsProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null)
  const getThree = useThree((three) => three.get)
  // Xoay điện thoại thì căn lại. Đổi kích thước lặt vặt, như thanh địa chỉ co giãn, thì không.
  const isPortrait = useThree((three) => three.size.width < three.size.height)
  const depth = room.backZ - room.frontZ
  const radius = Math.hypot(room.halfWidth, room.height / 2, depth / 2)

  const targetY = room.height * 0.3
  const targetZ = room.frontZ + depth / 2

  useLayoutEffect(() => {
    const { camera, size } = getThree()
    const controls = controlsRef.current
    if (!controls || !(camera instanceof PerspectiveCamera)) return
    // Màn hình dọc thì bề ngang hẹp hơn, camera phải lùi xa hơn mới thấy hết phòng.
    const verticalHalf = MathUtils.degToRad(camera.fov / 2)
    const horizontalHalf = Math.atan(Math.tan(verticalHalf) * (size.width / size.height))
    const distance = radius / Math.sin(Math.min(verticalHalf, horizontalHalf))
    // Tắt quán tính của lần kéo trước, nếu không phòng còn trôi tiếp sau khi đã về chỗ.
    controls.enableDamping = false
    controls.update()
    controls.target.set(0, targetY, targetZ)
    camera.position.copy(controls.target).addScaledVector(OVERVIEW_DIRECTION, distance * 0.95)
    controls.update()
    controls.enableDamping = true
  }, [getThree, targetY, targetZ, radius, isPortrait, requests])

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={false}
      minDistance={2}
      maxDistance={radius * 6}
      maxPolarAngle={lowestCameraAngle(tiers, { y: targetY, z: targetZ })}
    />
  )
}
