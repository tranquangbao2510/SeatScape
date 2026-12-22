import {
  BoxGeometry,
  Mesh,
  MeshStandardMaterial,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/**
 * Hình dạng một chiếc ghế, gồm một hoặc nhiều phần, mỗi phần một chất liệu. Số phần nên ít vì mỗi
 * phần là một lần vẽ cho cả phòng.
 *
 * Quy ước, áp dụng cho cả model từ Blender: đơn vị mét, gốc toạ độ nằm trên sàn ngay
 * dưới tâm ghế, mặt ghế nhìn về phía Z âm, rộng không quá 0,6 m.
 */
export type SeatModel = {
  geometry: BufferGeometry
  material: Material
  /** Phần vải, đổi màu được theo trạng thái ghế. Trong Blender là chất liệu tên `fabric`. */
  isFabric: boolean
}[]

type Vector = [x: number, y: number, z: number]

function box(size: Vector, position: Vector): BufferGeometry {
  // RoundedBoxGeometry không dùng index, nên khối thường cũng phải bỏ index mới ghép chung được.
  return new BoxGeometry(...size).toNonIndexed().translate(...position)
}

function cushion(size: Vector, position: Vector, tilt = 0): BufferGeometry {
  return new RoundedBoxGeometry(...size, 2, 0.045).rotateX(tilt).translate(...position)
}

/** Ghế ghép từ khối đơn giản, dùng khi không tải được model. */
export const blockSeat: SeatModel = [
  {
    geometry: mergeGeometries([
      cushion([0.47, 0.14, 0.5], [0, 0.43, -0.02], 0.06),
      cushion([0.47, 0.62, 0.12], [0, 0.76, 0.26], 0.16),
      cushion([0.36, 0.17, 0.11], [0, 1.08, 0.31], 0.16),
    ]),
    material: new MeshStandardMaterial({ color: '#c23349', roughness: 0.85 }),
    isFabric: true,
  },
  {
    geometry: mergeGeometries([
      box([0.05, 0.04, 0.42], [-0.265, 0.64, 0.02]),
      box([0.05, 0.04, 0.42], [0.265, 0.64, 0.02]),
      box([0.035, 0.62, 0.26], [-0.265, 0.31, 0.08]),
      box([0.035, 0.62, 0.26], [0.265, 0.31, 0.08]),
      box([0.5, 0.05, 0.3], [0, 0.34, 0.06]),
    ]),
    material: new MeshStandardMaterial({ color: '#3b3e4d', roughness: 0.6 }),
    isFabric: false,
  },
]

/** Mỗi mesh trong file là một phần của ghế. Model làm từ `models/seat.py`. */
export function toSeatModel(scene: Object3D): SeatModel {
  const parts: SeatModel = []
  scene.updateMatrixWorld()
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return
    parts.push({
      geometry: object.geometry.clone().applyMatrix4(object.matrixWorld),
      material: object.material,
      isFabric: object.material.name === 'fabric',
    })
  })
  return parts
}
