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

/** Một mesh của ghế. */
export type SeatPart = {
  geometry: BufferGeometry
  material: Material
  /** Phần vải, đổi màu được theo trạng thái ghế. */
  isFabric: boolean
  /**
   * Tay vịn và chân bên trái ghế. Ghế kế bên dùng chung, nên bên phải chỉ có khi không còn ghế nào
   * ngồi sát.
   */
  isArm: boolean
}

/**
 * Hình một mẫu ghế, gồm nhiều mức chi tiết xếp từ kỹ tới sơ sài. Mỗi mức dùng cho ghế cách mắt dưới
 * `range` mét, mức cuối dùng cho mọi ghế còn lại.
 *
 * Quy ước, áp dụng cho cả model từ Blender: đơn vị mét, gốc toạ độ nằm trên sàn ngay dưới tâm ghế,
 * mặt ghế nhìn về phía Z âm, tay vịn chung nằm ở x = -SEAT_PITCH / 2.
 */
export type SeatModel = { range: number; parts: SeatPart[] }[]

/** Hai ghế có tay vịn chung thì tâm cách nhau chừng này mét. */
export const SEAT_PITCH = 0.6

type Vector = [x: number, y: number, z: number]

function box(size: Vector, position: Vector): BufferGeometry {
  // RoundedBoxGeometry không dùng index, nên khối thường cũng phải bỏ index mới ghép chung được.
  return new BoxGeometry(...size).toNonIndexed().translate(...position)
}

function cushion(size: Vector, position: Vector, tilt = 0): BufferGeometry {
  return new RoundedBoxGeometry(...size, 2, 0.045).rotateX(tilt).translate(...position)
}

/** Ghế ghép từ khối đơn giản, dùng khi không tải được model. */
const blockParts: SeatPart[] = [
  {
    geometry: mergeGeometries([
      cushion([0.47, 0.14, 0.5], [0, 0.43, -0.02], 0.06),
      cushion([0.47, 0.62, 0.12], [0, 0.76, 0.26], 0.16),
      cushion([0.36, 0.17, 0.11], [0, 1.08, 0.31], 0.16),
    ]),
    material: new MeshStandardMaterial({ color: '#c23349', roughness: 0.85 }),
    isFabric: true,
    isArm: false,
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
    isArm: false,
  },
]

export const blockSeat: SeatModel = [{ range: Infinity, parts: blockParts }]

/** Tên mức trong file, và tầm dùng của nó. Gần hơn 2,5 m thì mới thấy rõ đường may và vân vải. */
const LEVELS = { near: 2.5, mid: 5.5, far: Infinity }

/** Đọc file làm từ `models/seats.py`. Tên mesh ở đó có dạng `near_body_fabric`. */
export function toSeatModel(scene: Object3D): SeatModel {
  scene.updateMatrixWorld()
  return Object.entries(LEVELS).map(([level, range]) => {
    const parts: SeatPart[] = []
    scene.traverse((object) => {
      const [itsLevel, group, kind] = object.name.split('_')
      if (!(object instanceof Mesh) || itsLevel !== level) return
      parts.push({
        geometry: object.geometry.clone().applyMatrix4(object.matrixWorld),
        material: object.material,
        isFabric: kind === 'fabric',
        isArm: group === 'arm',
      })
    })
    if (parts.length === 0) throw new Error(`Model ghế thiếu mức chi tiết ${level}`)
    return { range, parts }
  })
}
