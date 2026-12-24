type Point = { x: number; y: number }

type Options = { canStart?: () => boolean; onPinch?: (factor: number) => void }

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * Theo con trỏ đang kéo trên phần tử, báo từng quãng đã dời bằng pixel. Có `onPinch` thì theo thêm
 * ngón thứ hai: đang đặt hai ngón thì báo khoảng cách giữa chúng vừa đổi mấy lần, nhấc một ngón thì
 * ngón còn lại kéo tiếp. Trả về hàm gỡ ra.
 */
export function trackDrag(
  element: HTMLElement,
  onDrag: (dx: number, dy: number) => void,
  { canStart = () => true, onPinch }: Options = {},
): () => void {
  const pointers = new Map<number, Point>()
  function start(event: PointerEvent) {
    if (event.button !== 0 || pointers.size >= (onPinch ? 2 : 1) || !canStart()) return
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    element.setPointerCapture(event.pointerId)
  }
  function move(event: PointerEvent) {
    const last = pointers.get(event.pointerId)
    if (!last) return
    const next = { x: event.clientX, y: event.clientY }
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1]
    pointers.set(event.pointerId, next)
    if (!other) {
      onDrag(next.x - last.x, next.y - last.y)
      return
    }
    const [before, after] = [distance(last, other), distance(next, other)]
    if (before > 0 && after > 0) onPinch?.(after / before)
  }
  function end(event: PointerEvent) {
    pointers.delete(event.pointerId)
  }
  // Chuyển cửa sổ khi đang giữ chuột thì không có pointerup, chỉ có lostpointercapture.
  const endings = ['pointerup', 'pointercancel', 'lostpointercapture'] as const
  element.addEventListener('pointerdown', start)
  element.addEventListener('pointermove', move)
  endings.forEach((name) => element.addEventListener(name, end))
  return () => {
    element.removeEventListener('pointerdown', start)
    element.removeEventListener('pointermove', move)
    endings.forEach((name) => element.removeEventListener(name, end))
  }
}
