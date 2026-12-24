import {
  Color,
  DynamicDrawUsage,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  MathUtils,
  Matrix4,
  MeshStandardMaterial,
  type Material,
  type Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Seat } from '../venueLayout'
import { SEAT_PITCH, type SeatModel, type SeatPart } from './seatModel'

/** Đo khoảng cách từ mắt tới giữa ghế, không phải tới sàn. */
const SEAT_MIDDLE = 0.6
/** Đang ở mức kỹ thì lùi xa thêm chừng này mới đổi, để đứng ngay ranh giới ghế không nhấp nháy. */
const STICKINESS = 1.15
/** Vẽ ghế trước sàn và tường, để không phải tô phần bị ghế che. Ghế gần lại vẽ trước ghế xa. */
const BEFORE_ROOM = -10

/** Các chỗ đặt một nhóm mesh: thân ghế, hoặc tay vịn. */
type Spots = { matrices: Float32Array; seatIndexes: number[] }

/** Các mesh luôn nằm cùng chỗ với nhau, nên dùng chung danh sách vị trí và màu. */
type Batch = {
  level: number
  spots: Spots
  matrices: InstancedBufferAttribute
  colors: InstancedBufferAttribute
  meshes: InstancedMesh[]
}

function placeAll(spots: { matrix: Matrix4; seatIndex: number }[]): Spots {
  const matrices = new Float32Array(spots.length * 16)
  spots.forEach(({ matrix }, i) => matrix.toArray(matrices, i * 16))
  return { matrices, seatIndexes: spots.map((spot) => spot.seatIndex) }
}

const seatMatrix = (seat: Seat) =>
  new Matrix4().makeRotationY(MathUtils.degToRad(seat.yaw)).setPosition(seat.x, seat.y, seat.z)

/** Ghế có ghế khác ngồi sát bên phải thì dùng chung tay vịn của ghế đó. */
function needsRightArm(seat: Seat, right: Seat | undefined): boolean {
  return (
    !right ||
    right.segment !== seat.segment ||
    Math.hypot(right.x - seat.x, right.z - seat.z) > SEAT_PITCH + 0.05
  )
}

const placeKey = (seat: Seat, number = seat.number) => `${seat.section} ${seat.row} ${number}`

/** Màu của từng ghế được nhân với màu chất liệu, nên chất liệu phải trắng thì màu mới ra đúng. */
function toWhite(material: Material): Material {
  const white = material.clone()
  if (white instanceof MeshStandardMaterial) white.color.set('white')
  return white
}

/**
 * Mọi ghế cùng một mẫu, vẽ bằng InstancedMesh: card đồ hoạ nhận hình một lần rồi lặp lại ở từng vị
 * trí. Ghế gần mắt dùng hình kỹ, ghế xa dùng hình nhẹ. Gọi `update` trước mỗi lần vẽ.
 */
export class SeatField {
  readonly group = new Group()
  /** Ghế thứ i ở đây là bản sao thứ i của `hitMesh`. */
  readonly seats: readonly Seat[]
  /** Hình nhẹ của mọi ghế, không vẽ ra. Chỉ để biết con trỏ đang chỉ vào ghế nào. */
  readonly hitMesh: InstancedMesh
  /** Màu vải khi ghế ở trạng thái bình thường. */
  readonly fabricColor: Color
  private readonly ranges: number[]
  private readonly levels: Uint8Array
  private readonly colors: Float32Array
  private readonly batches: Batch[]
  private readonly whiteMaterials: Material[] = []

  constructor(seats: readonly Seat[], model: SeatModel) {
    this.seats = seats
    this.ranges = model.map((level) => level.range)
    this.levels = new Uint8Array(seats.length).fill(model.length - 1)
    this.colors = new Float32Array(seats.length * 3).fill(1)

    const bodies = seats.map((seat, seatIndex) => ({ matrix: seatMatrix(seat), seatIndex }))
    const byPlace = new Map(seats.map((seat) => [placeKey(seat), seat]))
    const toTheRight = new Matrix4().makeTranslation(SEAT_PITCH, 0, 0)
    const rightArms = bodies
      .filter(({ seatIndex }) => {
        const seat = seats[seatIndex]!
        return needsRightArm(seat, byPlace.get(placeKey(seat, seat.number + 1)))
      })
      .map(({ matrix, seatIndex }) => ({ matrix: matrix.clone().multiply(toTheRight), seatIndex }))
    const bodySpots = placeAll(bodies)
    const armSpots = placeAll([...bodies, ...rightArms])

    this.batches = model.flatMap(({ parts }, level) => [
      this.createBatch(
        level,
        bodySpots,
        parts.filter((part) => !part.isArm),
      ),
      this.createBatch(
        level,
        armSpots,
        parts.filter((part) => part.isArm),
      ),
    ])

    const lightest = model.at(-1)!.parts
    const fabric = lightest.find((part) => part.isFabric)?.material
    this.fabricColor =
      fabric instanceof MeshStandardMaterial ? fabric.color.clone() : new Color('white')
    this.hitMesh = new InstancedMesh(
      mergeGeometries(
        lightest.map(({ geometry }) => {
          const shape = geometry.index ? geometry.toNonIndexed() : geometry.clone()
          for (const name of Object.keys(shape.attributes)) {
            if (name !== 'position') shape.deleteAttribute(name)
          }
          return shape
        }),
      ),
      undefined,
      seats.length,
    )
    this.hitMesh.instanceMatrix.copyArray(bodySpots.matrices)
    this.hitMesh.visible = false
    this.fill()
  }

  private createBatch(level: number, spots: Spots, parts: SeatPart[]): Batch {
    const count = spots.seatIndexes.length
    const matrices = new InstancedBufferAttribute(new Float32Array(count * 16), 16)
    const colors = new InstancedBufferAttribute(new Float32Array(count * 3), 3)
    matrices.setUsage(DynamicDrawUsage)
    colors.setUsage(DynamicDrawUsage)
    const meshes = parts.map((part) => {
      const material = part.isFabric ? toWhite(part.material) : part.material
      if (part.isFabric) this.whiteMaterials.push(material)
      const mesh = new InstancedMesh(part.geometry, material, 0)
      mesh.instanceMatrix = matrices
      if (part.isFabric) mesh.instanceColor = colors
      mesh.renderOrder = BEFORE_ROOM + level
      // Ghế trải khắp phòng, nên hầu như lúc nào cũng có ghế trong khung hình.
      mesh.frustumCulled = false
      this.group.add(mesh)
      return mesh
    })
    return { level, spots, matrices, colors, meshes }
  }

  setColors(colorOf: (seat: Seat) => Color) {
    this.seats.forEach((seat, i) => colorOf(seat).toArray(this.colors, i * 3))
    this.fill()
  }

  /**
   * Chọn mức chi tiết cho từng ghế theo mắt gần nó nhất. Vẽ từ nhiều mắt trong một khung hình thì đưa
   * hết vào một lần, để khỏi đổi qua đổi lại giữa hai lần vẽ. `shrink` là hình nhỏ đi mấy lần so với
   * lúc vẽ kín trang: hình nhỏ thì mắt không thấy được chi tiết, như khi nhìn từ xa hơn.
   */
  update(eyes: readonly Vector3[], shrink = 1) {
    let isChanged = false
    this.seats.forEach((seat, i) => {
      let distance = Infinity
      for (const { x, y, z } of eyes) {
        distance = Math.min(distance, Math.hypot(seat.x - x, seat.y + SEAT_MIDDLE - y, seat.z - z))
      }
      distance *= shrink
      const current = this.levels[i]!
      const level = this.ranges.findIndex(
        (range, candidate) => distance < (current <= candidate ? range * STICKINESS : range),
      )
      if (level === current) return
      this.levels[i] = level
      isChanged = true
    })
    if (isChanged) this.fill()
  }

  /** Chép vị trí và màu của từng ghế vào mức chi tiết của nó. */
  private fill() {
    for (const { level, spots, matrices, colors, meshes } of this.batches) {
      if (meshes.length === 0) continue
      let count = 0
      spots.seatIndexes.forEach((seatIndex, spot) => {
        if (this.levels[seatIndex] !== level) return
        for (let k = 0; k < 16; k++) {
          matrices.array[count * 16 + k] = spots.matrices[spot * 16 + k]!
        }
        for (let k = 0; k < 3; k++) colors.array[count * 3 + k] = this.colors[seatIndex * 3 + k]!
        count++
      })
      for (const attribute of [matrices, colors]) {
        attribute.clearUpdateRanges()
        attribute.addUpdateRange(0, count * attribute.itemSize)
        attribute.needsUpdate = true
      }
      for (const mesh of meshes) mesh.count = count
    }
  }

  dispose() {
    for (const { meshes } of this.batches) meshes.forEach((mesh) => mesh.dispose())
    this.whiteMaterials.forEach((material) => material.dispose())
    this.hitMesh.geometry.dispose()
    this.hitMesh.dispose()
  }
}
