import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import type { Seat } from '../venueLayout'

const MAX_YAW = MathUtils.degToRad(100)
const MAX_PITCH = MathUtils.degToRad(60)
const BASE_FOV = 60
const MIN_HORIZONTAL_FOV = 50

const tanOfHalf = (degrees: number) => Math.tan(MathUtils.degToRad(degrees / 2))
/**
 * Phóng to hết cỡ, góc dọc còn chừng này, bằng ống kính 50 mm. Hẹp nữa thì sân khấu gần đúng cỡ
 * ngoài đời, nhưng không còn thấy gì ở xung quanh.
 */
const NARROWEST_FOV = 27
/** Thu nhỏ hết cỡ, góc ngang được chừng này: ghế nào của rạp mẫu cũng thấy trọn màn chiếu. */
const WIDEST_HORIZONTAL_FOV = 95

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

/** Màn hình dọc tăng góc dọc để góc ngang không hẹp hơn 50°. */
const baseTan = (aspect: number) =>
  Math.max(tanOfHalf(BASE_FOV), tanOfHalf(MIN_HORIZONTAL_FOV) / aspect)

/** Giữ mức phóng trong giới hạn của khung hình. 1 là lúc vừa ngồi xuống, 2 là hình to gấp đôi. */
export function limitZoom(zoom: number, aspect: number): number {
  const base = baseTan(aspect)
  const widest = Math.max(base, tanOfHalf(WIDEST_HORIZONTAL_FOV) / aspect)
  return MathUtils.clamp(zoom, base / widest, base / tanOfHalf(NARROWEST_FOV))
}

/** Góc nhìn dọc của camera (độ) khi ngồi trên ghế. */
export function seatFov(aspect: number, zoom = 1): number {
  return MathUtils.radToDeg(2 * Math.atan(baseTan(aspect) / limitZoom(zoom, aspect)))
}
