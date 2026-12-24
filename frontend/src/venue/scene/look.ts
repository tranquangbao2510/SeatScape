import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import type { Seat } from '../venueLayout'

const MAX_YAW = MathUtils.degToRad(100)
const MAX_PITCH = MathUtils.degToRad(60)
const BASE_FOV = 60
const MIN_HORIZONTAL_FOV = 50
const MIN_HORIZONTAL_TAN = Math.tan(MathUtils.degToRad(MIN_HORIZONTAL_FOV / 2))

type Point = { x: number; y: number; z: number }

/**
 * Hướng nhìn tính bằng radian theo Euler YXZ của Three.js: (0, 0) nhìn thẳng về phía Z âm,
 * `yaw` dương quay sang trái, `pitch` dương ngước lên.
 */
export type Look = { yaw: number; pitch: number }

/** Mắt của người ngồi ở ghế này. */
export const eyeOf = ({ x, y, z }: Seat, eyeHeight: number) => new Vector3(x, y + eyeHeight, z)

export const toQuaternion = ({ yaw, pitch }: Look) =>
  new Quaternion().setFromEuler(new Euler(pitch, yaw, 0, 'YXZ'))

export function lookAt(from: Point, to: Point): Look {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const dz = to.z - from.z
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }
}

/**
 * Cộng thêm góc quay và chặn trong tầm cổ người đang ngồi (±100° ngang, ±60° dọc). `seatYaw` là
 * hướng ghế quay mặt về, tính bằng radian.
 */
export function turn(look: Look, yaw: number, pitch: number, seatYaw: number): Look {
  return {
    yaw: MathUtils.clamp(look.yaw + yaw, seatYaw - MAX_YAW, seatYaw + MAX_YAW),
    pitch: MathUtils.clamp(look.pitch + pitch, -MAX_PITCH, MAX_PITCH),
  }
}

/**
 * Góc nhìn dọc của camera (độ) khi ngồi trên ghế. Màn hình dọc tăng góc dọc để góc ngang không
 * hẹp hơn 50°.
 */
export function seatFov(aspect: number): number {
  const vertical = MathUtils.radToDeg(2 * Math.atan(MIN_HORIZONTAL_TAN / aspect))
  return Math.max(BASE_FOV, vertical)
}
