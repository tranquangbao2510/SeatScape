import { expect, test } from 'vitest'
import { cinemaLayout } from '../testLayout'
import { closestDistance, lowestCameraAngle, roomSize } from './roomSize'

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
    const elevation = Math.PI / 2 - lowestCameraAngle(tiers, { y: 2, z: targetZ }, closest)
    for (let distance = closest; distance < 30; distance += 0.25) {
      const camera = {
        y: 2 + distance * Math.sin(elevation),
        z: targetZ + distance * Math.cos(elevation),
      }
      const floor = tiers.findLast((tier) => tier.frontZ <= camera.z)
      expect(camera.y).toBeGreaterThan(floor?.y ?? 0)
    }
  }
})

test('dời điểm nhìn qua mép bậc thì góc thấp nhất không nhảy đột ngột', () => {
  const { tiers } = cinemaLayout(20)
  const edge = tiers[8]!.frontZ
  const before = lowestCameraAngle(tiers, { y: 2, z: edge - 0.001 }, 4)
  const after = lowestCameraAngle(tiers, { y: 2, z: edge + 0.001 }, 4)
  expect(Math.abs(before - after)).toBeLessThan(0.01)
})
