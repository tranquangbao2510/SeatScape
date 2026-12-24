import { beforeEach, expect, test, vi } from 'vitest'
import { trackDrag } from './drag'

let element: HTMLElement
beforeEach(() => {
  element = document.createElement('div')
  element.setPointerCapture = () => {}
})

const fire = (type: string, pointerId: number, clientX = 0, clientY = 0) =>
  element.dispatchEvent(new PointerEvent(type, { pointerId, clientX, clientY, button: 0 }))

test('hai ngón thì chỉ phóng to, nhấc một ngón thì ngón còn lại kéo tiếp mà không giật', () => {
  const [onDrag, onPinch] = [vi.fn(), vi.fn()]
  trackDrag(element, onDrag, { onPinch })
  fire('pointerdown', 1, 100, 0)
  fire('pointermove', 1, 90, 5)
  expect(onDrag.mock.calls).toEqual([[-10, 5]])

  fire('pointerdown', 2, 190, 5)
  fire('pointermove', 2, 240, 5)
  fire('pointermove', 1, 40, 5)
  expect(onPinch.mock.calls.map(([factor]) => factor as number)).toEqual([1.5, 200 / 150])
  expect(onDrag).toHaveBeenCalledTimes(1)

  // Ngón đặt xuống trước được nhấc lên trước.
  fire('pointerup', 1, 40, 5)
  fire('pointermove', 2, 243, 9)
  expect(onDrag).toHaveBeenLastCalledWith(3, 4)
})

test('không cần phóng to thì ngón thứ hai không ảnh hưởng gì', () => {
  const onDrag = vi.fn()
  trackDrag(element, onDrag)
  fire('pointerdown', 1)
  fire('pointerdown', 2, 50, 50)
  fire('pointermove', 2, 80, 80)
  fire('pointermove', 1, 7, 0)
  expect(onDrag.mock.calls).toEqual([[7, 0]])
})

test('chưa cho kéo thì đặt ngón xuống không tính, gỡ ra rồi thì không báo nữa', () => {
  const onDrag = vi.fn()
  let canStart = false
  const stop = trackDrag(element, onDrag, { canStart: () => canStart })
  fire('pointerdown', 1)
  fire('pointermove', 1, 9, 9)
  expect(onDrag).not.toHaveBeenCalled()

  canStart = true
  fire('pointerdown', 1)
  stop()
  fire('pointermove', 1, 20, 20)
  expect(onDrag).not.toHaveBeenCalled()
})
