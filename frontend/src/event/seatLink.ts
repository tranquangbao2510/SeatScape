import type { SessionData } from './events'
import { hasEnded } from './holds'
import { seatsText } from './saleState'

/** Ghế và góc nhìn mà người gửi muốn cho bạn bè xem. */
export type SeatLink = {
  seatIds: readonly number[]
  /** Đang nhìn từ ghế nào: một ghế là ngồi thử, hai ghế là so sánh, không có thì là toàn cảnh. */
  viewedIds: readonly number[]
}

const NONE: readonly number[] = []
/** Địa chỉ ai cũng sửa được. Mỗi người chỉ chọn được vài ghế nên dài hơn chừng này là không phải link thật. */
const MAX_LINKED_SEATS = 20

/** Link chỉ có số của suất và số của ghế, không có gì về người gửi. */
export function seatLink(sessionId: number, { seatIds, viewedIds }: SeatLink): string {
  // Có thể đang ngồi thử một ghế bạn bè gửi mà mình không chọn.
  const all = [...new Set([...seatIds, ...viewedIds])]
  const view = viewedIds.length > 0 ? `&view=${viewedIds.join(',')}` : ''
  return new URL(`/sessions/${sessionId}?seats=${all.join(',')}${view}`, location.origin).href
}

const readIds = (text: string | null) => [
  ...new Set((text ?? '').split(',').filter((id) => /^\d{1,15}$/.test(id))),
]

/** `search` là phần sau dấu hỏi của địa chỉ. */
export function readSeatLink(search: string): SeatLink {
  const params = new URLSearchParams(search)
  const seatIds = readIds(params.get('seats')).map(Number).slice(0, MAX_LINKED_SEATS)
  const viewedIds = readIds(params.get('view')).map(Number)
  const isValidView = viewedIds.length <= 2 && viewedIds.every((id) => seatIds.includes(id))
  return { seatIds, viewedIds: isValidView ? viewedIds : NONE }
}

/** Bỏ những ghế không có trong suất này, ví dụ ban tổ chức đã xoá. */
export function keepKnown(link: SeatLink, { prices }: SessionData): SeatLink {
  const viewedIds = link.viewedIds.every((id) => prices.has(id)) ? link.viewedIds : NONE
  return { seatIds: link.seatIds.filter((id) => prices.has(id)), viewedIds }
}

/** Điều người mở link cần biết ngay, `null` nếu mọi ghế trong link vẫn chọn được. */
export function linkNotice(
  { seatIds }: SeatLink,
  { prices, availability }: SessionData,
  nameOf: (seatId: number) => string,
): string | null {
  if (seatIds.length === 0) return null
  if (hasEnded(availability)) return 'Suất này đã ngừng bán. Bạn vẫn xem được ghế bạn bè gửi.'
  const pick = (ids: readonly number[]) => seatIds.filter((id) => ids.includes(id)).map(nameOf)
  const missing = seatIds.filter((id) => !prices.has(id)).length
  const held = pick(availability.held)
  const sold = pick(availability.sold)
  const sentences = [
    // Người gửi thường giữ ghế xong mới gửi link, đừng để bạn bè tưởng là mất ghế.
    held.length > 0 && `${seatsText(held)} đang có người giữ, có thể là chính người gửi link.`,
    sold.length > 0 && `${seatsText(sold)} đã bán, có thể người gửi link đã mua.`,
    missing === seatIds.length
      ? 'Các ghế trong link không còn trong sơ đồ.'
      : missing > 0 && `${missing} ghế trong link không còn trong sơ đồ.`,
  ]
  return sentences.filter(Boolean).join(' ') || null
}
