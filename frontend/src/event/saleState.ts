import { ApiError } from '../api'
import { formatWait } from '../format'
import type { Availability } from './holds'

/** Ghế đang chọn và những gì backend nói về các ghế. */
export type SaleState = {
  availability: Availability
  selectedIds: readonly number[]
  /** Hết giờ giữ lúc nào, theo `performance.now()`. `null` là không giữ ghế nào. */
  holdEndsAt: number | null
  /** Hết lượt chọn ghế lúc nào. `null` nếu suất không có hàng chờ, hoặc lượt đã hết. */
  visitEndsAt: number | null
  /** Mở bán lúc nào. `null` nếu không còn phải chờ. */
  opensAt: number | null
  /** Chuyện vừa xảy ra mà người dùng cần biết. Còn hiện tới khi đóng hoặc có chuyện mới hơn. */
  notice: string | null
  /**
   * Nhóm ghế muốn có ở lần giữ hay bỏ giữ bị mất câu trả lời, rỗng nếu là bỏ giữ. Backend có thể đã làm
   * xong rồi, lần hỏi sau mới biết. `null` là không có lần nào như vậy.
   */
  unanswered: readonly number[] | null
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

  const isExpired = state.holdEndsAt !== null && state.holdEndsAt - now <= CLOCK_TOLERANCE_MS
  // Lần bấm bị mất câu trả lời hoá ra đã xong, nên không còn gì phải báo.
  const isGone = before !== null && after === null
  const isDone =
    state.unanswered !== null &&
    isSame(state.unanswered, after?.seatIds ?? []) &&
    !(isGone && isExpired)
  const unanswered = isDone || isGone ? null : state.unanswered

  let notice = isDone ? null : state.notice
  if (isGone && !isDone) {
    if (before.seatIds.every((id) => next.sold.includes(id))) {
      // Thường là chính mình vừa trả tiền ở tab khác, nhưng ở đây không biết chắc.
      notice = 'Các ghế này đã được bán. Nếu bạn vừa thanh toán thì vé nằm ở trang Tài khoản.'
    } else {
      notice = isExpired
        ? 'Đã hết giờ giữ ghế. Muốn giữ lại các ghế này thì chờ một lát, ghế khác thì giữ được ngay.'
        : 'Các ghế này không còn được giữ nữa.'
      if (lost.length) notice += ` ${seatsText(lost.map(nameOf))} đã có người khác lấy.`
    }
  } else if (lost.length) {
    notice = `${seatsText(lost.map(nameOf))} vừa có người khác lấy nên đã được bỏ khỏi lựa chọn.`
  } else if (state.availability.opensInMs !== null && next.onSale) {
    notice = 'Đã mở bán, giữ ghế được rồi.'
  }

  const holdEndsAt = after && now + after.msLeft
  const visitEndsAt = next.visitMsLeft === null ? null : now + next.visitMsLeft
  const opensAt = next.opensInMs === null ? null : now + next.opensInMs
  const isUnchanged =
    selectedIds === state.selectedIds &&
    notice === state.notice &&
    unanswered === state.unanswered &&
    isSameTime(holdEndsAt, state.holdEndsAt) &&
    isSameTime(visitEndsAt, state.visitEndsAt) &&
    isSameTime(opensAt, state.opensAt) &&
    sameAvailability(state.availability, next)
  return isUnchanged
    ? state
    : { availability: next, selectedIds, holdEndsAt, visitEndsAt, opensAt, notice, unanswered }
}

/** Câu trả lời đi đường lúc nhanh lúc chậm, lệch chưa tới một giây thì giữ đồng hồ đang chạy. */
const isSameTime = (a: number | null, b: number | null) =>
  a === null || b === null ? a === b : Math.abs(a - b) < 1000

const sameAvailability = (a: Availability, b: Availability) =>
  a.onSale === b.onSale &&
  a.layoutRevision === b.layoutRevision &&
  a.sessionRevision === b.sessionRevision &&
  a.maxSeats === b.maxSeats &&
  isIdentical(a.held, b.held) &&
  isIdentical(a.sold, b.sold) &&
  isIdentical(a.myHold?.seatIds ?? [], b.myHold?.seatIds ?? [])

/**
 * Backend không cho giữ, hoặc không có câu trả lời. Ghế đã mất thì bỏ khỏi lựa chọn.
 *
 * @param wanted nhóm ghế muốn có, rỗng nếu là bỏ giữ
 */
export function refuse(
  state: SaleState,
  error: unknown,
  wanted: readonly number[],
  nameOf: (seatId: number) => string,
): SaleState {
  if (error instanceof ApiError && error.status === 410) {
    return {
      ...state,
      availability: { ...state.availability, onSale: false, opensInMs: null },
      opensAt: null,
      notice: 'Suất này đã ngừng bán nên không giữ ghế được nữa.',
    }
  }
  if (isTooEarly(error)) return { ...state, notice: 'Suất này chưa tới giờ mở bán.' }
  const resting = conflictingSeats(error, 'restingSeatIds')
  if (resting) {
    const wait = formatWait((error as ApiError).retryAfter)
    return {
      ...state,
      notice: `Bạn vừa giữ hết giờ ${resting.map(nameOf).join(', ')} nên phải nhường cho người khác. Sau ${wait} mới giữ lại được, ghế khác thì giữ được ngay.`,
    }
  }
  const taken = conflictingSeats(error, 'seatIds')
  if (!taken) {
    return { ...state, notice: 'Không gọi được máy chủ. Hãy thử lại.', unanswered: wanted }
  }
  const lost = `${seatsText(taken.map(nameOf))} vừa có người khác lấy`
  return {
    ...state,
    selectedIds: state.selectedIds.filter((id) => !taken.includes(id)),
    notice: state.availability.myHold
      ? `${lost} nên chưa đổi được. Các ghế đang giữ vẫn còn nguyên.`
      : `${lost} nên chưa giữ được ghế nào. Hãy chọn ghế khác rồi giữ lại.`,
  }
}

const isTooEarly = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 409 &&
  typeof (error.body as { opensInMs?: number } | null)?.opensInMs === 'number'

/** Các ghế làm cho cả nhóm không giữ được: `seatIds` đã có người lấy, `restingSeatIds` mình vừa giữ hết giờ. */
function conflictingSeats(error: unknown, reason: 'seatIds' | 'restingSeatIds'): number[] | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null
  const seatIds = ((error.body ?? {}) as Record<string, number[] | undefined>)[reason]
  return seatIds?.length ? seatIds : null
}
