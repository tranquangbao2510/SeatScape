import { ExtrudeGeometry, Shape } from 'three'

type Range = [from: number, to: number]

/** Một đoạn vành khăn quanh gốc toạ độ, cân giữa phía Z dương. `halfSweep` tính bằng radian. */
export function arcBlock(radius: Range, y: Range, halfSweep: number): ExtrudeGeometry {
  // Vẽ hình trên mặt phẳng XY rồi đùn lên và lật nằm xuống: y của hình vẽ thành -z trong phòng.
  const middle = -Math.PI / 2
  const shape = new Shape()
  shape.absarc(0, 0, radius[1], middle - halfSweep, middle + halfSweep, false)
  shape.absarc(0, 0, radius[0], middle + halfSweep, middle - halfSweep, true)
  shape.closePath()
  const geometry = new ExtrudeGeometry(shape, {
    depth: y[1] - y[0],
    bevelEnabled: false,
    curveSegments: 48,
  })
  return geometry.rotateX(-Math.PI / 2).translate(0, y[0], 0)
}
