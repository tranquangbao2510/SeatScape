import { MathUtils } from 'three'
import type { Tier } from '../venueLayout'
import { BACK_WALKWAY } from './roomSize'

/** Đường bay vồng lên một chút, để đi từ ghế này sang ghế kia không xuyên qua các ghế ở giữa. */
const USUAL_LIFT = 1.2
/** Cao mấy cũng chỉ tới đây, để không vọt lên trời khi chỗ vướng nằm sát đầu đường bay. */
const MAX_LIFT = 8
/** Bay qua bậc ghế thì cách mặt bậc ít nhất chừng này mét. */
const CLEARANCE = 0.7
const SAMPLES = 100

type Point = { x: number; y: number; z: number }

/** Mặt bậc cao nhất ngay bên dưới một điểm trên mặt bằng, 0 nếu ở đó chỉ có sàn. */
export function floorHeight(tiers: Tier[], x: number, z: number): number {
  const radius = Math.hypot(x, z)
  const angle = Math.abs(MathUtils.radToDeg(Math.atan2(x, z)))
  const below = tiers.filter((tier) =>
    tier.shape === 'ARC'
      ? radius >= tier.innerRadius &&
        radius <= tier.outerRadius + BACK_WALKWAY &&
        angle <= tier.halfSweep
      : z >= tier.frontZ && z <= tier.backZ + BACK_WALKWAY,
  )
  return Math.max(0, ...below.map((tier) => tier.y))
}

/** Đường bay phải vồng lên bao nhiêu mét ở giữa để không chui qua khán đài. */
export function flightLift(tiers: Tier[], from: Point, to: Point): number {
  const distance = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)
  let lift = Math.min(USUAL_LIFT, distance / 4)
  for (let i = 1; i < SAMPLES; i++) {
    const t = i / SAMPLES
    const floor = floorHeight(
      tiers,
      MathUtils.lerp(from.x, to.x, t),
      MathUtils.lerp(from.z, to.z, t),
    )
    const missing = floor + CLEARANCE - MathUtils.lerp(from.y, to.y, t)
    // Bậc 0 là sàn phòng, camera luôn ở trên rồi.
    if (floor > 0) lift = Math.max(lift, missing / Math.sin(Math.PI * t))
  }
  return Math.min(lift, MAX_LIFT)
}
