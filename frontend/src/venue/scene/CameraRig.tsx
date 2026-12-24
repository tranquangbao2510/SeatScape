import { useEffect, useLayoutEffect, useRef, type ComponentRef } from 'react'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, PerspectiveCamera, type Quaternion, type Vector3 } from 'three'
import { prefersStill } from '../../motion'
import type { Seat, VenueLayout } from '../venueLayout'
import { trackDrag } from './drag'
import { flightLift } from './flight'
import { eyeOf, lookAt, seatFov, toQuaternion, turn, type Look } from './look'
import { farthestDistance, OVERVIEW_FOV, overviewView, type OrbitView } from './overview'
import { closestDistance, lowestCameraAngle, type RoomSize } from './roomSize'

const FLIGHT_MS = 1400

type Pose = { position: Vector3; quaternion: Quaternion; fov: number }
type Flight = { from: Pose; to: Pose; lift: number; startedAt: number | null }

function applyPose(camera: PerspectiveCamera, { position, quaternion, fov }: Pose) {
  camera.position.copy(position)
  camera.quaternion.copy(quaternion)
  camera.fov = fov
  camera.updateProjectionMatrix()
}

function orbitPose({ position, target }: OrbitView): Pose {
  const camera = new PerspectiveCamera()
  camera.position.copy(position)
  camera.lookAt(target)
  return { position: camera.position, quaternion: camera.quaternion, fov: OVERVIEW_FOV }
}

type Controls = ComponentRef<typeof OrbitControls>

/** Bỏ phần quán tính còn lại của lần kéo trước mà không làm camera nhúc nhích. */
function stopInertia(controls: Controls) {
  const { object: camera, target } = controls
  const position = camera.position.clone()
  const quaternion = camera.quaternion.clone()
  const center = target.clone()
  controls.enableDamping = false
  controls.update()
  controls.enableDamping = true
  camera.position.copy(position)
  camera.quaternion.copy(quaternion)
  target.copy(center)
}

type Props = {
  layout: VenueLayout
  room: RoomSize
  /** Tăng số này lên một thì camera về góc ban đầu. */
  overviewRequests: number
  /** Ghế đang ngồi thử, `null` là đang đứng nhìn toàn cảnh. */
  viewedSeat: Seat | null
  /** Đang so sánh hai ghế bằng camera khác: tới chỗ mới ngay, đừng bay mà không ai thấy. */
  isHidden: boolean
}

/**
 * Điều khiển camera ở hai chế độ: đứng ngoài xoay quanh phòng, và ngồi ở một ghế nhìn quanh. Đổi
 * chế độ thì camera bay từ chỗ đang đứng tới chỗ mới.
 */
export function CameraRig({ layout, room, overviewRequests, viewedSeat, isHidden }: Props) {
  const controlsRef = useRef<Controls>(null)
  const flightRef = useRef<Flight | null>(null)
  /** Hướng đang nhìn khi ngồi ở ghế, `null` khi nhìn toàn cảnh. */
  const lookRef = useRef<Look | null>(null)
  const seatYawRef = useRef(0)
  /** Chỗ đứng trước khi vào ghế, để quay lại đúng chỗ đó. */
  const returnRef = useRef<(OrbitView & { isPortrait: boolean }) | null>(null)
  const getThree = useThree((three) => three.get)
  const canvas = useThree((three) => three.gl.domElement)
  const { width, height } = useThree((three) => three.size)
  // Xoay điện thoại thì căn lại. Đổi kích thước lặt vặt, như thanh địa chỉ co giãn, thì không.
  const isPortrait = width < height
  const { eyeHeight, focus, tiers } = layout
  const overview = overviewView(room, 1)
  const minDistance = closestDistance(tiers, overview.target.y)

  useLayoutEffect(() => {
    const { camera, size } = getThree()
    const controls = controlsRef.current
    if (!controls || !(camera instanceof PerspectiveCamera) || lookRef.current) return
    const view = overviewView(room, size.width / size.height)
    flightRef.current = null
    returnRef.current = null
    stopInertia(controls)
    controls.target.copy(view.target)
    controls.maxPolarAngle = lowestCameraAngle(tiers, view.target, minDistance)
    applyPose(camera, orbitPose(view))
    controls.enabled = true
    controls.update()
  }, [getThree, room, tiers, minDistance, isPortrait, overviewRequests])

  useLayoutEffect(() => {
    const { camera, size, invalidate } = getThree()
    const controls = controlsRef.current
    if (!controls || !(camera instanceof PerspectiveCamera)) return

    let to: Pose
    if (viewedSeat) {
      if (!returnRef.current) {
        stopInertia(controls)
        returnRef.current = {
          position: camera.position.clone(),
          target: controls.target.clone(),
          isPortrait: size.width < size.height,
        }
      }
      controls.enabled = false
      const eye = eyeOf(viewedSeat, eyeHeight)
      lookRef.current = lookAt(eye, focus)
      seatYawRef.current = MathUtils.degToRad(viewedSeat.yaw)
      to = {
        position: eye,
        quaternion: toQuaternion(lookRef.current),
        fov: seatFov(size.width / size.height),
      }
    } else {
      if (!lookRef.current || !returnRef.current) return
      lookRef.current = null
      const nowPortrait = size.width < size.height
      if (returnRef.current.isPortrait !== nowPortrait) {
        // Điện thoại đã xoay trong lúc ngồi, chỗ đứng cũ không còn vừa khung hình.
        returnRef.current = {
          ...overviewView(room, size.width / size.height),
          isPortrait: nowPortrait,
        }
      }
      to = orbitPose(returnRef.current)
    }
    flightRef.current = {
      from: {
        position: camera.position.clone(),
        quaternion: camera.quaternion.clone(),
        fov: camera.fov,
      },
      to,
      lift: flightLift(tiers, camera.position, to.position),
      startedAt: null,
    }
    invalidate()
  }, [getThree, viewedSeat, eyeHeight, focus, room, tiers])

  useLayoutEffect(() => {
    const { camera } = getThree()
    if (!lookRef.current || !(camera instanceof PerspectiveCamera)) return
    const fov = seatFov(width / height)
    if (flightRef.current) {
      flightRef.current.to.fov = fov
    } else {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
  }, [getThree, width, height])

  useFrame(({ camera, invalidate }) => {
    const flight = flightRef.current
    if (!flight || !(camera instanceof PerspectiveCamera)) return
    const { from, to, lift } = flight
    const now = performance.now()
    flight.startedAt ??= now
    const still = isHidden || prefersStill()
    const progress = still ? 1 : Math.min(1, (now - flight.startedAt) / FLIGHT_MS)
    if (progress < 1) {
      const t = MathUtils.smootherstep(progress, 0, 1)
      const position = from.position.clone().lerp(to.position, t)
      position.y += Math.sin(Math.PI * t) * lift
      applyPose(camera, {
        position,
        quaternion: from.quaternion.clone().slerp(to.quaternion, t),
        fov: MathUtils.lerp(from.fov, to.fov, t),
      })
      invalidate()
      return
    }
    flightRef.current = null
    applyPose(camera, to)
    const controls = controlsRef.current
    if (!lookRef.current && returnRef.current && controls) {
      controls.target.copy(returnRef.current.target)
      controls.maxPolarAngle = lowestCameraAngle(tiers, controls.target, minDistance)
      controls.enabled = true
      returnRef.current = null
    }
  })

  useEffect(() => {
    // Đổi ghế thì gắn lại từ đầu, để cú kéo dở ở ghế cũ không quay luôn ghế mới.
    if (!viewedSeat) return
    const canLook = () => flightRef.current === null
    return trackDrag(
      canvas,
      (dx, dy) => {
        const { camera, size, invalidate } = getThree()
        if (!lookRef.current || !canLook() || !(camera instanceof PerspectiveCamera)) return
        // Kéo cảnh đi bao nhiêu thì cảnh đi theo ngón tay bấy nhiêu.
        const perPixel = MathUtils.degToRad(camera.fov) / size.height
        lookRef.current = turn(lookRef.current, dx * perPixel, dy * perPixel, seatYawRef.current)
        camera.quaternion.copy(toQuaternion(lookRef.current))
        invalidate()
      },
      canLook,
    )
  }, [canvas, viewedSeat, getThree])

  /** Dời điểm nhìn tới đâu cũng không ra khỏi phòng, và camera không chui xuống bậc ghế. */
  function keepInsideRoom() {
    const controls = controlsRef.current
    if (!controls?.enabled) return
    const { target, object } = controls
    const inside = target.clone()
    inside.x = MathUtils.clamp(target.x, -room.halfWidth, room.halfWidth)
    inside.z = MathUtils.clamp(target.z, room.frontZ, room.backZ)
    object.position.add(inside).sub(target)
    target.copy(inside)
    controls.maxPolarAngle = lowestCameraAngle(tiers, target, minDistance)
  }

  return (
    <OrbitControls
      ref={controlsRef}
      onChange={keepInsideRoom}
      // Dời theo mặt sàn, và lăn chuột thì phóng về phía con trỏ, để tới được ghế ở góc phòng.
      screenSpacePanning={false}
      zoomToCursor
      minDistance={minDistance}
      maxDistance={farthestDistance(room)}
    />
  )
}
