import { expect, test } from 'vitest'
import { cinemaLayout } from '../testLayout'
import { lowestCameraAngle, roomSize } from './roomSize'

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

test('camera ở góc thấp nhất vẫn nằm trên mọi bậc phía sau, dù phóng gần hay xa', () => {
  const { tiers } = cinemaLayout(20)
  const target = { y: 2, z: 12 }
  const angle = lowestCameraAngle(tiers, target)

  for (const tier of tiers.filter((t) => t.frontZ > target.z)) {
    const cameraY = target.y + (tier.frontZ - target.z) / Math.tan(angle)
    expect(cameraY).toBeGreaterThan(tier.y)
  }
})
