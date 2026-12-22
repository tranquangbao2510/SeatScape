import type { Tier, VenueLayout } from '../venueLayout'

const SIDE_WALKWAY = 1.5
const BACK_WALKWAY = 1.6
const SCREEN_MARGIN = 0.7
const SCREEN_TO_FRONT_WALL = 0.3
const HEADROOM = 3
const CAMERA_CLEARANCE = 0.3

/** Kích thước vỏ phòng. Phòng cân hai bên trục x = 0, sàn ở y = 0. */
export type RoomSize = { halfWidth: number; height: number; frontZ: number; backZ: number }

/** Vỏ phòng ôm vừa ghế và màn hình, nên thêm bớt hàng ghế thì phòng dài ngắn theo. */
export function roomSize({ focus, seats, tiers }: VenueLayout): RoomSize {
  const seatsHalfWidth = Math.max(...seats.map((seat) => Math.abs(seat.x)))
  const screenHalfWidth = Math.abs(focus.x) + focus.width / 2
  return {
    halfWidth: Math.max(seatsHalfWidth + SIDE_WALKWAY, screenHalfWidth + SCREEN_MARGIN),
    height: Math.max(
      focus.y + focus.height / 2 + SCREEN_MARGIN,
      Math.max(...tiers.map((tier) => tier.y)) + HEADROOM,
    ),
    frontZ: focus.z - SCREEN_TO_FRONT_WALL,
    backZ: Math.max(...tiers.map((tier) => tier.backZ)) + BACK_WALKWAY,
  }
}

/**
 * Camera quay quanh `target` được hạ thấp tới góc nào, tính từ phương thẳng đứng, mà không chui vào
 * lòng các bậc ghế phía sau.
 */
export function lowestCameraAngle(tiers: Tier[], target: { y: number; z: number }): number {
  const slopes = tiers
    .filter((tier) => tier.frontZ > target.z)
    .map((tier) => (tier.y + CAMERA_CLEARANCE - target.y) / (tier.frontZ - target.z))
  return Math.PI / 2 - Math.atan(Math.max(0.02, ...slopes))
}
