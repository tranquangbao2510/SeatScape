/** Lăn chuột chừng này thì hình to lên hay nhỏ đi mấy lần. Lăn lên là phóng to. */
export function wheelZoom({ deltaY, deltaMode }: WheelEvent): number {
  // Firefox tính theo dòng, trình duyệt khác tính theo pixel.
  const pixels = deltaMode === WheelEvent.DOM_DELTA_LINE ? deltaY * 33 : deltaY
  return Math.exp(-pixels * 0.002)
}
