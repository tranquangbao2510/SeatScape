/** Theo một con trỏ đang kéo trên phần tử, báo từng quãng đã dời bằng pixel. Trả về hàm gỡ ra. */
export function trackDrag(
  element: HTMLElement,
  onDrag: (dx: number, dy: number) => void,
  canStart = () => true,
): () => void {
  let last: { id: number; x: number; y: number } | null = null
  function start(event: PointerEvent) {
    if (event.button !== 0 || last || !canStart()) return
    last = { id: event.pointerId, x: event.clientX, y: event.clientY }
    element.setPointerCapture(event.pointerId)
  }
  function move(event: PointerEvent) {
    if (last?.id !== event.pointerId) return
    const [dx, dy] = [event.clientX - last.x, event.clientY - last.y]
    last = { id: event.pointerId, x: event.clientX, y: event.clientY }
    onDrag(dx, dy)
  }
  function end(event: PointerEvent) {
    if (last?.id === event.pointerId) last = null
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
