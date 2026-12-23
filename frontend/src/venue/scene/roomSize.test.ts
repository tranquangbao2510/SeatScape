import { expect, test } from 'vitest'
import { cinemaLayout, concertLayout } from '../testLayout'
import { BACK_WALKWAY, closestDistance, lowestCameraAngle, roomSize } from './roomSize'

test('thêm hàng ghế thì phòng dài ra, bề ngang giữ nguyên', () => {
  const small = roomSize(cinemaLayout(3))
  const large = roomSize(cinemaLayout(5))

  expect(large.backZ - small.backZ).toBe(2)
  expect(large.halfWidth).toBe(small.halfWidth)
  expect(large.frontZ).toBe(small.frontZ)
})

test('phòng luôn chứa trọn màn hình, và hàng cuối còn chỗ trên đầu', () => {
  const layout = cinemaLayout(20)
  const room = roomSize(layout)

  expect(room.halfWidth).toBeGreaterThan(layout.focus.width / 2)
  expect(room.height).toBeGreaterThan(layout.focus.y + layout.focus.height / 2)
  expect(room.height).toBeGreaterThan(layout.tiers.at(-1)!.y + 2)
})

test('camera ở góc thấp nhất luôn nằm trên bậc bên dưới nó, dù nhìn vào đâu, gần hay xa', () => {
  const { tiers } = cinemaLayout(20)
  const closest = closestDistance(tiers, 2)
  for (let targetZ = 5; targetZ < 25; targetZ += 0.25) {
    const elevation = Math.PI / 2 - lowestCameraAngle(tiers, { x: 0, y: 2, z: targetZ }, closest)
    for (let distance = closest; distance < 30; distance += 0.25) {
      const camera = {
        y: 2 + distance * Math.sin(elevation),
        z: targetZ + distance * Math.cos(elevation),
      }
      const floor = tiers.findLast((tier) => tier.shape === 'STRAIGHT' && tier.frontZ <= camera.z)
      expect(camera.y).toBeGreaterThan(floor?.y ?? 0)
    }
  }
})

test('dời điểm nhìn qua mép bậc thì góc thấp nhất không nhảy đột ngột', () => {
  const { tiers } = cinemaLayout(20)
  const tier = tiers[8]!
  if (tier.shape !== 'STRAIGHT') throw new Error('Rạp phim chỉ có bậc thẳng')
  const edge = tier.frontZ
  const before = lowestCameraAngle(tiers, { x: 0, y: 2, z: edge - 0.001 }, 4)
  const after = lowestCameraAngle(tiers, { x: 0, y: 2, z: edge + 0.001 }, 4)
  expect(Math.abs(before - after)).toBeLessThan(0.01)
})

test('phòng concert ôm cả sân khấu lẫn khán đài cong', () => {
  const room = roomSize(concertLayout())
  expect(room.frontZ).toBeLessThan(-10)
  expect(room.backZ).toBeGreaterThan(22)
  // Bậc cong ngoài cùng, kể cả lối đi phía sau, trải ra 60 độ mỗi bên.
  expect(room.halfWidth).toBeGreaterThan((22 + BACK_WALKWAY) * Math.sin(Math.PI / 3))
  // Trần cao hơn khung đèn trên sân khấu.
  expect(room.height).toBeGreaterThan(9)
})

test('camera không chui vào bậc cong, dù nhìn vào đâu và đứng ở hướng nào', () => {
  const { tiers } = concertLayout()
  const closest = closestDistance(tiers, 2)
  for (const target of [
    { x: 0, y: 2, z: 5 },
    { x: 15, y: 2, z: 10 },
    { x: -5, y: 2, z: 21 },
  ]) {
    const elevation = Math.PI / 2 - lowestCameraAngle(tiers, target, closest)
    for (let azimuth = 0; azimuth < Math.PI * 2; azimuth += 0.1) {
      for (let distance = closest; distance < 40; distance += 0.25) {
        const flat = distance * Math.cos(elevation)
        const radius = Math.hypot(
          target.x + flat * Math.sin(azimuth),
          target.z + flat * Math.cos(azimuth),
        )
        const floor = tiers.findLast((tier) => tier.shape === 'ARC' && tier.innerRadius <= radius)
        expect(2 + distance * Math.sin(elevation)).toBeGreaterThan(floor?.y ?? 0)
      }
    }
  }
})
