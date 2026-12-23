import { MathUtils } from 'three'
import { expect, test } from 'vitest'
import { cinemaLayout, concertLayout } from '../testLayout'
import { flightLift, floorHeight } from './flight'

test('độ cao mặt bậc tính đúng ở trong, ngoài và bên hông khán đài cong', () => {
  const { tiers } = concertLayout()
  expect(floorHeight(tiers, 0, 10)).toBe(0)
  expect(floorHeight(tiers, 0, 20.5)).toBe(2)
  expect(floorHeight(tiers, 0, 21.5)).toBe(3)
  // Ngồi lệch 80 độ thì đã ra khỏi khán đài, vốn chỉ rộng 60 độ mỗi bên.
  expect(floorHeight(tiers, 20.5 * Math.sin(1.4), 20.5 * Math.cos(1.4))).toBe(0)
})

test('bay từ sau khán đài xuống sàn thì vượt qua khán đài chứ không chui qua', () => {
  const { tiers } = concertLayout()
  const from = { x: 0, y: 4, z: 28 }
  const to = { x: 0, y: 1.2, z: 10 }
  const lift = flightLift(tiers, from, to)
  for (let t = 0.01; t < 1; t += 0.01) {
    const z = MathUtils.lerp(from.z, to.z, t)
    const y = MathUtils.lerp(from.y, to.y, t) + Math.sin(Math.PI * t) * lift
    expect(y).toBeGreaterThan(floorHeight(tiers, 0, z) + 0.5)
  }
  // Không có gì chắn thì vẫn vồng nhẹ như cũ.
  expect(flightLift(tiers, { x: 0, y: 1.2, z: 5 }, to)).toBe(1.2)
})

test('chuyển sang ghế bên cạnh thì gần như không vồng', () => {
  const { tiers } = cinemaLayout(5)
  expect(flightLift(tiers, { x: 0, y: 2.2, z: 7.6 }, { x: 0.6, y: 2.2, z: 7.6 })).toBeCloseTo(0.15)
})
