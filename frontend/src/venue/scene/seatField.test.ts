import {
  BoxGeometry,
  Color,
  Matrix4,
  MeshStandardMaterial,
  Vector3,
  type InstancedMesh,
} from 'three'
import { expect, test } from 'vitest'
import { testView } from '../testLayout'
import type { Seat } from '../venueLayout'
import { SeatField } from './seatField'
import type { SeatModel } from './seatModel'

/** Một hàng ghế cách nhau 0,6 m, lối đi nằm sau ghế số 3. */
const row: Seat[] = Array.from({ length: 6 }, (_, i) => ({
  id: i + 1,
  section: 'MAIN',
  row: 'A',
  number: i + 1,
  x: i * 0.6 + (i >= 3 ? 1.2 : 0),
  y: 0,
  z: 5,
  yaw: 0,
  segment: i >= 3 ? 2 : 1,
  view: testView,
}))

const part = (isFabric: boolean, isArm: boolean) => ({
  geometry: new BoxGeometry(),
  material: new MeshStandardMaterial({ color: '#c23349' }),
  isFabric,
  isArm,
})
const model: SeatModel = [2.5, 7, Infinity].map((range) => ({
  range,
  parts: [part(true, false), part(false, false), part(false, true)],
}))

/** Mỗi mức có ba mesh theo thứ tự trong `model`. */
const meshOf = (field: SeatField, level: number, index: number) =>
  field.group.children[level * 3 + index] as InstancedMesh
const counts = (field: SeatField, index: number) =>
  model.map((_, level) => meshOf(field, level, index).count)

function xs(mesh: InstancedMesh): number[] {
  const matrix = new Matrix4()
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, matrix)
    return Number(new Vector3().setFromMatrixPosition(matrix).x.toFixed(2))
  }).sort((a, b) => a - b)
}

const beside = (seat: Seat, distance: number) => new Vector3(seat.x, 0.6, seat.z + distance)

test('ghế càng gần mắt càng dùng hình kỹ, và ghế nào cũng được vẽ đúng một lần', () => {
  const field = new SeatField(row, model)
  expect(counts(field, 0)).toEqual([0, 0, 6])

  // Ghế 1 đến 3 cách không quá 2,4 m. Ghế 4 đến 6 cách từ 3,2 m đến 4,4 m.
  field.update([beside(row[0]!, 1)])
  expect(counts(field, 0)).toEqual([3, 3, 0])
  expect(xs(meshOf(field, 0, 0))).toEqual([0, 0.6, 1.2])
  expect(xs(meshOf(field, 1, 0))).toEqual([3, 3.6, 4.2])

  field.update([beside(row[0]!, 50)])
  expect(counts(field, 0)).toEqual([0, 0, 6])
})

test('nhìn từ hai mắt thì ghế nào gần một trong hai mắt cũng dùng hình kỹ', () => {
  const field = new SeatField(row, model)
  field.update([beside(row[0]!, 1), beside(row[5]!, 1)])
  expect(counts(field, 0)).toEqual([6, 0, 0])

  // Hình nhỏ đi một nửa thì ghế cách 2,4 m chỉ cần nét như ghế cách 4,8 m.
  field.update([beside(row[0]!, 2.4)], 2)
  expect(counts(field, 0)[0]).toBe(0)
})

test('lùi qua ranh giới một chút thì chưa đổi hình', () => {
  const field = new SeatField([row[0]!], model)
  field.update([beside(row[0]!, 2.6)])
  expect(counts(field, 0)).toEqual([0, 1, 0])
  field.update([beside(row[0]!, 2.4)])
  expect(counts(field, 0)).toEqual([1, 0, 0])
  field.update([beside(row[0]!, 2.6)])
  expect(counts(field, 0)).toEqual([1, 0, 0])
  field.update([beside(row[0]!, 3)])
  expect(counts(field, 0)).toEqual([0, 1, 0])
})

test('hai ghế sát nhau chung một tay vịn, ghế cạnh lối đi có thêm tay vịn bên phải', () => {
  const field = new SeatField(row, model)
  // Gốc của tay vịn là tâm ghế bên phải nó, nên tay vịn cuối dãy nằm ở chỗ một ghế không có thật.
  expect(xs(meshOf(field, 2, 2))).toEqual([0, 0.6, 1.2, 1.8, 3, 3.6, 4.2, 4.8])
})

test('ghế thưa quá thì mỗi ghế có đủ hai tay vịn', () => {
  const wide = row.slice(0, 2).map((seat, i) => ({ ...seat, x: i }))
  expect(counts(new SeatField(wide, model), 2)).toEqual([0, 0, 4])
})

test('màu đi theo ghế khi ghế đổi mức chi tiết', () => {
  const field = new SeatField(row, model)
  const red = new Color(1, 0, 0)
  const blue = new Color(0, 0, 1)
  field.setColors((seat) => (seat.id === 1 ? red : blue))
  field.update([beside(row[0]!, 2.45)])

  const near = meshOf(field, 0, 0)
  const color = new Color()
  near.getColorAt(0, color)
  expect(near.count).toBe(1)
  expect(color.equals(red)).toBe(true)
  // Màu ghế nhân với màu chất liệu, nên chất liệu phải trắng.
  expect((near.material as MeshStandardMaterial).color.getHexString()).toBe('ffffff')
  expect(field.fabricColor.getHexString()).toBe('c23349')
  expect(meshOf(field, 0, 1).instanceColor).toBeNull()
})
