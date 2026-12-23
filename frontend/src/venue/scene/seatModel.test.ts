import { Box3, Texture } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { expect, test } from 'vitest'
import { SEAT_PITCH, toSeatModel, type SeatPart } from './seatModel'
import arena from './seats/arena.glb?url&inline'
import folding from './seats/folding.glb?url&inline'
import rocker from './seats/rocker.glb?url&inline'

async function loadModel(data: string) {
  const loader = new GLTFLoader()
  // jsdom không giải mã được ảnh. Ở đây chỉ kiểm tra hình khối.
  loader.register(() => ({ name: 'no-images', loadTexture: () => Promise.resolve(new Texture()) }))
  return toSeatModel((await loader.loadAsync(data)).scene)
}

function boundsOf(parts: SeatPart[]): Box3 {
  const bounds = new Box3()
  for (const { geometry } of parts) {
    geometry.computeBoundingBox()
    bounds.union(geometry.boundingBox!)
  }
  return bounds
}

const triangles = (parts: SeatPart[]) =>
  parts.reduce((sum, part) => sum + part.geometry.index!.count / 3, 0)

test.each([
  { name: 'rocker', data: rocker, sharesArms: true, height: 1.1 },
  { name: 'arena', data: arena, sharesArms: true, height: 0.93 },
  { name: 'folding', data: folding, sharesArms: false, height: 0.88 },
])('model $name đúng quy ước và đủ nhẹ', async ({ data, sharesArms, height }) => {
  const model = await loadModel(data)

  // Phòng 2.000 ghế thì hầu hết là ghế xa, mỗi tam giác thêm vào mức cuối là thêm gần 2.000 tam giác.
  const limits = [9000, 1800, 500]
  expect(model.map((level) => level.range)).toEqual([2.5, 5.5, Infinity])
  for (const [i, { parts }] of model.entries()) {
    expect(triangles(parts)).toBeLessThanOrEqual(limits[i]!)
    // Mỗi phần là một lần vẽ, nên thân và tay vịn mỗi thứ chỉ có một phần vải và một phần khung.
    const body = parts.filter((part) => !part.isArm)
    const arm = parts.filter((part) => part.isArm)
    expect(body.map((part) => part.isFabric).sort()).toEqual([false, true])
    expect(arm.length > 0).toBe(sharesArms)
    expect(arm.length).toBeLessThanOrEqual(2)

    const bounds = boundsOf(parts)
    expect(bounds.min.y).toBeCloseTo(0, 1)
    expect(bounds.max.y).toBeGreaterThan(height - 0.03)
    expect(bounds.max.y).toBeLessThan(height + 0.03)
    // Thân phải lọt giữa hai tay vịn chung, không thì đè lên ghế bên cạnh.
    const width = boundsOf(body)
    expect(width.min.x).toBeGreaterThan(-SEAT_PITCH / 2 - 0.005)
    expect(width.max.x).toBeLessThan(SEAT_PITCH / 2 + 0.005)
    if (sharesArms) {
      const center = boundsOf(arm)
      expect((center.min.x + center.max.x) / 2).toBeCloseTo(-SEAT_PITCH / 2, 2)
    }

    // Ghế nhìn về phía Z âm nên đỉnh tựa lưng phải nằm phía Z dương.
    const fabric = body.find((part) => part.isFabric)!.geometry.getAttribute('position')
    let top = 0
    for (let k = 1; k < fabric.count; k++) if (fabric.getY(k) > fabric.getY(top)) top = k
    expect(fabric.getZ(top)).toBeGreaterThan(0.15)
  }
})
