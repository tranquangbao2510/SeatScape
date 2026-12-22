import { Box3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { expect, test } from 'vitest'
import seatData from './seat.glb?url&inline'
import { toSeatModel } from './seatModel'

test('model ghế từ Blender đúng quy ước và đủ nhẹ', async () => {
  const gltf = await new GLTFLoader().loadAsync(seatData)
  const model = toSeatModel(gltf.scene)
  expect(model.map((part) => part.isFabric)).toEqual([true, false])

  const bounds = new Box3()
  let triangles = 0
  for (const { geometry } of model) {
    geometry.computeBoundingBox()
    bounds.union(geometry.boundingBox!)
    triangles += geometry.index!.count / 3
  }
  // Phòng 2.000 ghế thì mỗi tam giác thêm vào là thêm 2.000 tam giác phải vẽ.
  expect(triangles).toBeLessThanOrEqual(800)
  expect(bounds.min.y).toBeCloseTo(0)
  expect(bounds.max.x - bounds.min.x).toBeLessThanOrEqual(0.6)

  // Đỉnh cao nhất thuộc tựa đầu. Ghế nhìn về phía Z âm nên tựa đầu phải nằm phía Z dương.
  const fabric = model[0]!.geometry.getAttribute('position')
  let top = 0
  for (let i = 1; i < fabric.count; i++) if (fabric.getY(i) > fabric.getY(top)) top = i
  expect(fabric.getY(top)).toBeGreaterThan(1)
  expect(fabric.getZ(top)).toBeGreaterThan(0.2)
})
