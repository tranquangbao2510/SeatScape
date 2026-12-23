import { MathUtils } from 'three'
import type { Tier, VenueLayout } from '../venueLayout'

const SIDE_WALKWAY = 1.5
/** Lối đi phía sau hàng ghế cuối. */
export const BACK_WALKWAY = 1.6
const SCREEN_MARGIN = 0.7
const SCREEN_TO_FRONT_WALL = 0.3
const STAGE_TO_FRONT_WALL = 1
/** Trên sân khấu có màn LED và khung đèn treo, cần trần cao hơn rạp phim. */
const STAGE_CLEARANCE = 9
const HEADROOM = 3
const CAMERA_CLEARANCE = 0.3
/** Luôn cao hơn điểm nhìn một chút, để không nhìn từ dưới sàn lên. */
const LOWEST_ELEVATION = 0.02

/** Kích thước vỏ phòng. Phòng cân hai bên trục x = 0, sàn ở y = 0. */
export type RoomSize = { halfWidth: number; height: number; frontZ: number; backZ: number }

/** Vỏ phòng ôm vừa ghế và màn hình hay sân khấu, nên thêm bớt hàng ghế thì phòng dài ngắn theo. */
export function roomSize({ focus, stage, seats, tiers }: VenueLayout): RoomSize {
  const seatsHalfWidth = Math.max(...seats.map((seat) => Math.abs(seat.x)))
  const screenHalfWidth = Math.abs(focus.x) + focus.width / 2
  const arcHalfWidth = Math.max(
    0,
    ...tiers.map((tier) =>
      tier.shape === 'ARC'
        ? (tier.outerRadius + BACK_WALKWAY) * Math.sin(MathUtils.degToRad(tier.halfSweep))
        : 0,
    ),
  )
  const stageHalfWidth = (stage?.width ?? 0) / 2
  return {
    halfWidth: Math.max(
      seatsHalfWidth + SIDE_WALKWAY,
      arcHalfWidth + SCREEN_MARGIN,
      stageHalfWidth + SIDE_WALKWAY,
      screenHalfWidth + SCREEN_MARGIN,
    ),
    height: Math.max(
      stage ? stage.height + STAGE_CLEARANCE : focus.y + focus.height / 2 + SCREEN_MARGIN,
      Math.max(...tiers.map((tier) => tier.y)) + HEADROOM,
    ),
    frontZ: stage ? -stage.depth - STAGE_TO_FRONT_WALL : focus.z - SCREEN_TO_FRONT_WALL,
    backZ: Math.max(...tiers.map(backOf)) + BACK_WALKWAY,
  }
}

/** Điểm xa sân khấu nhất của bậc theo trục Z. */
function backOf(tier: Tier): number {
  return tier.shape === 'ARC' ? tier.outerRadius : tier.backZ
}

/** Từ một điểm trên mặt bằng đi ngắn nhất bao nhiêu mét thì tới mép trước của bậc. */
function gapTo(tier: Tier, { x, z }: { x: number; z: number }): number {
  return tier.shape === 'ARC' ? tier.innerRadius - Math.hypot(x, z) : tier.frontZ - z
}

/**
 * Camera được lại gần điểm nhìn tới đâu. Điểm nhìn ở độ cao cố định nên có thể nằm dưới các bậc
 * cao phía sau. Phòng càng dốc thì càng phải đứng xa hơn, nếu không sẽ lọt vào lòng bậc.
 */
export function closestDistance(tiers: Tier[], targetY: number): number {
  const highest = Math.max(...tiers.map((tier) => tier.y)) + CAMERA_CLEARANCE
  return Math.max(4, (highest - targetY) * 1.25)
}

/**
 * Camera quay quanh `target`, cách ít nhất `minDistance`, được hạ thấp tới góc nào, tính từ phương
 * thẳng đứng, mà không chui vào lòng các bậc ghế bên dưới và phía sau.
 */
export function lowestCameraAngle(
  tiers: Tier[],
  target: { x: number; y: number; z: number },
  minDistance: number,
): number {
  const elevations = tiers.map((tier) => {
    const rise = tier.y + CAMERA_CLEARANCE - target.y
    const behind = gapTo(tier, target)
    // Cao hơn bậc ngay từ khoảng cách gần nhất, hoặc đã đủ cao khi lùi tới mép bậc, một là đủ.
    const alwaysAbove = Math.asin(MathUtils.clamp(rise / minDistance, 0, 1))
    return behind > 0 ? Math.min(alwaysAbove, Math.atan(rise / behind)) : alwaysAbove
  })
  return Math.PI / 2 - Math.max(LOWEST_ELEVATION, ...elevations)
}
