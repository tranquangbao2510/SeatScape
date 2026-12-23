import { PerspectiveCamera, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { concertLayout } from '../testLayout'
import { OVERVIEW_FOV, overviewView } from './overview'
import { roomSize } from './roomSize'

test.each([0.5, 0.75, 1, 1.8])(
  'khung hình tỉ lệ %f thì mọi góc sàn đều nằm trong hình',
  (aspect) => {
    const room = roomSize(concertLayout())
    const { position, target } = overviewView(room, aspect)
    const camera = new PerspectiveCamera(OVERVIEW_FOV, aspect)
    camera.position.copy(position)
    camera.lookAt(target)
    camera.updateMatrixWorld()
    for (const x of [-room.halfWidth, room.halfWidth]) {
      for (const z of [room.frontZ, room.backZ]) {
        const point = new Vector3(x, 0, z).project(camera)
        expect(Math.abs(point.x)).toBeLessThan(1.001)
        expect(Math.abs(point.y)).toBeLessThan(1.001)
      }
    }
  },
)
