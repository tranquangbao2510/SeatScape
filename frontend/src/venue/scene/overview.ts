import { MathUtils, Vector3 } from 'three'
import type { RoomSize } from './roomSize'

/** Góc nhìn dọc của camera khi đứng ngoài nhìn cả phòng, tính bằng độ. */
export const OVERVIEW_FOV = 45

/** Được lùi xa nhất bao nhiêu lần bán kính của phòng. */
const MAX_ZOOM_OUT = 6

/** Hướng nhìn ban đầu: từ phía sau, bên phải và trên cao, nhìn về màn hình. */
const DIRECTION = new Vector3(0.5, 0.75, 1).normalize()

/** Chỗ camera đứng và điểm nó xoay quanh. */
export type OrbitView = { position: Vector3; target: Vector3 }

/** Góc nhìn ban đầu, lùi vừa đủ xa để thấy hết phòng. `aspect` là rộng chia cao của khung hình. */
export function overviewView(room: RoomSize, aspect: number): OrbitView & { radius: number } {
  const depth = room.backZ - room.frontZ
  const radius = Math.hypot(room.halfWidth, room.height / 2, depth / 2)
  // Màn hình dọc thì bề ngang hẹp hơn, camera phải lùi xa hơn mới thấy hết phòng.
  const verticalHalf = MathUtils.degToRad(OVERVIEW_FOV / 2)
  const horizontalHalf = Math.atan(Math.tan(verticalHalf) * aspect)
  const distance = radius / Math.sin(Math.min(verticalHalf, horizontalHalf))
  const target = new Vector3(0, room.height * 0.3, room.frontZ + depth / 2)
  return {
    target,
    position: target.clone().addScaledVector(DIRECTION, distance * 0.95),
    radius,
  }
}

/** Camera được lùi ra xa điểm nhìn tối đa bao nhiêu mét. */
export function farthestDistance(room: RoomSize): number {
  return overviewView(room, 1).radius * MAX_ZOOM_OUT
}

/** Vẽ tới bao xa để lùi hết cỡ, nhìn từ góc nào, góc phòng đối diện cũng không bị cắt mất. */
export function drawDistance(room: RoomSize): number {
  const acrossRoom = Math.hypot(room.halfWidth * 2, room.height, room.backZ - room.frontZ)
  return farthestDistance(room) + acrossRoom
}
