import { ApiError } from '../api'
import type { Availability } from './holds'

/** Ghế đang chọn và những gì backend nói về các ghế. */
export type SaleState = {
  availability: Availability
  selectedIds: readonly number[]
  /** Hết giờ giữ lúc nào, theo `performance.now()`. `null` là không giữ ghế nào. */
  holdEndsAt: number | null
  /** Chuyện vừa xảy ra mà người dùng cần biết. Còn hiện tới khi đóng hoặc có chuyện mới hơn. */
  notice: string | null
}

/** Backend đã báo hết giờ mà đồng hồ ở đây còn chừng này thì vẫn coi là hết giờ. */
const CLOCK_TOLERANCE_MS = 2000

/** Cùng một nhóm ghế, không kể thứ tự chọn. */
const isSame = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((id) => b.includes(id))

/** Danh sách từ backend dài tới hai nghìn ghế nhưng đã xếp sẵn theo id, nên so từng chỗ một. */
const isIdentical = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((id, i) => id === b[i])

/** Các ghế đang chọn đúng bằng các ghế đang giữ. */
export const isHoldingSelection = ({ availability: { myHold }, selectedIds }: SaleState) =>
  myHold !== null && isSame(myHold.seatIds, selectedIds)

export const seatsText = (names: string[]) => `Ghế ${names.join(', ')}`

/**
 * Nhận câu trả lời mới của backend. Không có gì đổi thì trả về chính trạng thái cũ, để cứ vài giây
 * hỏi một lần mà không phải vẽ lại hai nghìn ghế.
 */
export function receive(
  state: SaleState,
  next: Availability,
  now: number,
  nameOf: (seatId: number) => string,
): SaleState {
  const before = state.availability.myHold
  const after = next.myHold
  const taken = new Set([...next.held, ...next.sold])
  const lost = state.selectedIds.filter((id) => taken.has(id))

  let selectedIds = lost.length
    ? state.selectedIds.filter((id) => !taken.has(id))
    : state.selectedIds
  // Chưa chọn gì khác với nhóm đang giữ thì đi theo backend, kể cả khi vừa giữ hay đổi ở tab khác.
  const isFollowing = isSame(state.selectedIds, before?.seatIds ?? [])
  if (after && isFollowing && !isSame(selectedIds, after.seatIds)) selectedIds = after.seatIds

  let notice = state.notice
  if (before && !after) {
    const isExpired = state.holdEndsAt !== null && state.holdEndsAt - now <= CLOCK_TOLERANCE_MS
    if (before.seatIds.every((id) => next.sold.includes(id))) {
      // Thường là chính mình vừa trả tiền ở tab khác, nhưng ở đây không biết chắc.
      notice = 'Các ghế này đã được bán. Nếu bạn vừa thanh toán thì vé nằm ở trang Tài khoản.'
    } else {
      notice = isExpired
        ? 'Đã hết giờ giữ ghế. Muốn lấy tiếp thì bấm giữ lại.'
        : 'Các ghế này không còn được giữ nữa.'
      if (lost.length) notice += ` ${seatsText(lost.map(nameOf))} đã có người khác lấy.`
    }
  } else if (lost.length) {
    notice = `${seatsText(lost.map(nameOf))} vừa có người khác lấy nên đã được bỏ khỏi lựa chọn.`
  }

  const holdEndsAt = after && now + after.msLeft
  const isUnchanged =
    selectedIds === state.selectedIds &&
    notice === state.notice &&
    // Câu trả lời đi đường lúc nhanh lúc chậm, lệch chưa tới một giây thì giữ đồng hồ đang chạy.
    (holdEndsAt === null
      ? state.holdEndsAt === null
      : state.holdEndsAt !== null && Math.abs(holdEndsAt - state.holdEndsAt) < 1000) &&
    sameAvailability(state.availability, next)
  return isUnchanged ? state : { availability: next, selectedIds, holdEndsAt, notice }
}

const sameAvailability = (a: Availability, b: Availability) =>
  a.onSale === b.onSale &&
  a.layoutRevision === b.layoutRevision &&
  a.maxSeats === b.maxSeats &&
  isIdentical(a.held, b.held) &&
  isIdentical(a.sold, b.sold) &&
  isIdentical(a.myHold?.seatIds ?? [], b.myHold?.seatIds ?? [])

/** Backend không cho giữ. Ghế đã mất thì bỏ khỏi lựa chọn. */
export function refuse(
  state: SaleState,
  error: unknown,
  nameOf: (seatId: number) => string,
): SaleState {
  if (error instanceof ApiError && error.status === 410) {
    return {
      ...state,
      availability: { ...state.availability, onSale: false },
      notice: 'Suất này đã ngừng bán nên không giữ ghế được nữa.',
    }
  }
  const taken = takenSeats(error)
  if (!taken) return { ...state, notice: 'Không gọi được máy chủ. Hãy thử lại.' }
  const lost = `${seatsText(taken.map(nameOf))} vừa có người khác lấy`
  return {
    ...state,
    selectedIds: state.selectedIds.filter((id) => !taken.includes(id)),
    notice: state.availability.myHold
      ? `${lost} nên chưa đổi được. Các ghế đang giữ vẫn còn nguyên.`
      : `${lost} nên chưa giữ được ghế nào. Hãy chọn ghế khác rồi giữ lại.`,
  }
}

/** Giữ không được vì có người lấy trước thì backend kể tên các ghế đó. */
function takenSeats(error: unknown): number[] | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null
  const { seatIds } = (error.body ?? {}) as { seatIds?: number[] }
  return seatIds?.length ? seatIds : null
}
