import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { limitZoom, lookAt, seatFov, turn } from './look'

test('hướng nhìn đúng với các ca tính tay', () => {
  const straight = lookAt({ x: 0, y: 1, z: 10 }, { x: 0, y: 1, z: 0 })
  expect(straight.yaw).toBeCloseTo(0)
  expect(straight.pitch).toBeCloseTo(0)

  // Tam giác 3-4-5: cách 5 m theo mặt sàn, cao hơn 5 m, nên ngước đúng 45 độ.
  const diagonal = lookAt({ x: 3, y: 1, z: 4 }, { x: 0, y: 6, z: 0 })
  expect(diagonal.yaw).toBeCloseTo(Math.atan2(3, 4))
  expect(diagonal.pitch).toBeCloseTo(Math.PI / 4)
})

test('hai ghế đối xứng quay đầu ngược chiều nhau một góc bằng nhau', () => {
  const screen = { x: 0, y: 4, z: 0 }
  const left = lookAt({ x: -6, y: 1.5, z: 10 }, screen)
  const right = lookAt({ x: 6, y: 1.5, z: 10 }, screen)

  expect(left.yaw).toBeLessThan(0)
  expect(left.yaw).toBeCloseTo(-right.yaw)
  expect(left.pitch).toBeCloseTo(right.pitch)
})

test('đặt góc đó lên camera của Three.js thì camera nhìn đúng vào điểm cần nhìn', () => {
  const cases = [
    { from: new Vector3(-4, 1.2, 9), to: new Vector3(0, 4, 0) },
    { from: new Vector3(5, 4.5, 14), to: new Vector3(-1, 2.5, 0) },
    { from: new Vector3(2, 3, 6), to: new Vector3(-3, 1, 11) },
  ]
  for (const { from, to } of cases) {
    const { yaw, pitch } = lookAt(from, to)
    const camera = new PerspectiveCamera()
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    const expected = to.clone().sub(from).normalize()
    expect(camera.getWorldDirection(new Vector3()).distanceTo(expected)).toBeCloseTo(0)
  }
})

test('nhìn quanh bị chặn ở 100 độ ngang và 60 độ dọc', () => {
  const start = { yaw: 0.2, pitch: -0.1 }
  const moved = turn(start, 0.3, 0.25, 0)
  expect(moved.yaw).toBeCloseTo(0.5)
  expect(moved.pitch).toBeCloseTo(0.15)

  const limit = { yaw: MathUtils.degToRad(100), pitch: MathUtils.degToRad(60) }
  expect(turn(start, 9, 9, 0)).toEqual(limit)
  expect(turn(start, -9, -9, 0)).toEqual({ yaw: -limit.yaw, pitch: -limit.pitch })

  // Ghế ở khán đài cong quay sẵn 60 độ thì tầm quay đầu cũng dời theo ghế.
  const seatYaw = MathUtils.degToRad(60)
  expect(turn(start, 9, 0, seatYaw).yaw).toBeCloseTo(MathUtils.degToRad(160))
  expect(turn(start, -9, 0, seatYaw).yaw).toBeCloseTo(MathUtils.degToRad(-40))
})

test('màn hình dọc mở rộng góc nhìn để bề ngang vẫn đủ 50 độ', () => {
  expect(seatFov(16 / 9)).toBeCloseTo(60)

  const aspect = 9 / 19.5
  const verticalHalf = MathUtils.degToRad(seatFov(aspect) / 2)
  const horizontal = 2 * Math.atan(Math.tan(verticalHalf) * aspect)
  expect(MathUtils.radToDeg(horizontal)).toBeCloseTo(50)
})

const horizontalFov = (aspect: number, zoom: number) =>
  MathUtils.radToDeg(
    2 * Math.atan(Math.tan(MathUtils.degToRad(seatFov(aspect, zoom) / 2)) * aspect),
  )

test('phóng to hai lần thì vật ở giữa hình to đúng gấp đôi', () => {
  const heightOf = (zoom: number) => {
    const camera = new PerspectiveCamera(seatFov(16 / 9, zoom), 16 / 9)
    camera.updateMatrixWorld()
    return new Vector3(0, 1, -10).project(camera).y
  }
  expect(heightOf(2)).toBeCloseTo(heightOf(1) * 2)
})

test('phóng to, thu nhỏ có giới hạn, và lúc đầu luôn nằm trong giới hạn đó', () => {
  for (const aspect of [16 / 9, 390 / 612, 844 / 240, 21 / 9]) {
    expect(limitZoom(1, aspect)).toBe(1)
    expect(seatFov(aspect, 99)).toBeCloseTo(27)
    expect(horizontalFov(aspect, 0.01)).toBeGreaterThan(94.9)
  }
  expect(horizontalFov(390 / 612, 0.01)).toBeCloseTo(95)
  expect(horizontalFov(16 / 9, 0.01)).toBeCloseTo(95)
})
