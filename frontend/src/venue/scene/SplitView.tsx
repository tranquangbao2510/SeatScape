import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { MathUtils, PerspectiveCamera } from 'three'
import type { Seat, VenueLayout } from '../venueLayout'
import { trackDrag } from './drag'
import { eyeOf, lookAt, seatFov, toQuaternion, turn, type Look } from './look'
import { drawDistance } from './overview'
import type { RoomSize } from './roomSize'

/** Hai khung trống trên trang. Cảnh nhìn từ mỗi ghế được vẽ đúng vào chỗ của khung đó. */
export type SplitFrames = {
  leftFrameRef: RefObject<HTMLDivElement | null>
  rightFrameRef: RefObject<HTMLDivElement | null>
}

type Side = { seat: Seat; look: Look; camera: PerspectiveCamera }

type Props = SplitFrames & { layout: VenueLayout; room: RoomSize; seats: readonly Seat[] }

/**
 * Nhìn từ hai ghế cùng lúc. Vẫn một khung vẽ và một phòng, chỉ vẽ hai lần bằng hai camera, nên không
 * phải nạp phòng và ghế lần thứ hai.
 */
export function SplitView({ layout, room, seats, leftFrameRef, rightFrameRef }: Props) {
  const getThree = useThree((three) => three.get)
  const sidesRef = useRef<Side[]>([])
  const { eyeHeight, focus } = layout

  useLayoutEffect(() => {
    sidesRef.current = seats.map((seat, i) => {
      const old = sidesRef.current[i]
      // Đổi ghế ở một bên thì bên kia vẫn giữ hướng đang nhìn.
      if (old?.seat === seat) return old
      const eye = eyeOf(seat, eyeHeight)
      const look = lookAt(eye, focus)
      const camera = new PerspectiveCamera(undefined, 1, 0.1, drawDistance(room))
      camera.position.copy(eye)
      camera.quaternion.copy(toQuaternion(look))
      return { seat, look, camera }
    })
    getThree().invalidate()
  }, [seats, eyeHeight, focus, room, getThree])

  useEffect(() => {
    const redraw = () => getThree().invalidate()
    const observer = new ResizeObserver(redraw)
    const stops = seats.map((seat, i) => {
      const frame = (i === 0 ? leftFrameRef : rightFrameRef).current
      if (!frame) return () => {}
      observer.observe(frame)
      return trackDrag(frame, (dx, dy) => {
        const side = sidesRef.current[i]!
        // Kéo cảnh đi bao nhiêu thì cảnh đi theo ngón tay bấy nhiêu.
        const perPixel = MathUtils.degToRad(side.camera.fov) / frame.clientHeight
        const seatYaw = MathUtils.degToRad(seat.yaw)
        side.look = turn(side.look, dx * perPixel, dy * perPixel, seatYaw)
        side.camera.quaternion.copy(toQuaternion(side.look))
        redraw()
      })
    })
    return () => {
      observer.disconnect()
      stops.forEach((stop) => stop())
      redraw()
    }
  }, [seats, leftFrameRef, rightFrameRef, getThree])

  // Có số ưu tiên thì React Three Fiber thôi tự vẽ, để phần này vẽ thay.
  useFrame(({ gl, scene, size }) => {
    const page = gl.domElement.getBoundingClientRect()
    // Ngoài hai khung thì để trong suốt, thấy nền của trang.
    gl.setClearColor('black', 0)
    gl.clear()
    gl.setScissorTest(true)
    ;[leftFrameRef, rightFrameRef].forEach(({ current: frame }, i) => {
      const side = sidesRef.current[i]
      if (!side || !frame?.clientHeight) return
      const { left, bottom, width, height } = frame.getBoundingClientRect()
      const box = [left - page.left, page.bottom - bottom, width, height] as const
      gl.setViewport(...box)
      gl.setScissor(...box)
      side.camera.aspect = width / height
      side.camera.fov = seatFov(side.camera.aspect)
      side.camera.updateProjectionMatrix()
      gl.render(scene, side.camera)
    })
    gl.setScissorTest(false)
    gl.setViewport(0, 0, size.width, size.height)
  }, 1)

  return null
}
