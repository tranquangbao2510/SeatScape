import { expect, test } from 'vitest'
import { ApiError } from '../api'
import type { Availability } from './holds'
import { receive, refuse, type SaleState } from './saleState'

const FREE: Availability = {
  onSale: true,
  opensInMs: null,
  isCancelled: false,
  layoutRevision: 1,
  sessionRevision: 0,
  maxSeats: 8,
  held: [],
  sold: [],
  myHold: null,
  visitMsLeft: null,
}
const holding = (seatIds: number[], msLeft = 600_000): Availability => ({
  ...FREE,
  myHold: { seatIds, total: 1, msLeft },
})
const start = (selectedIds: number[]): SaleState => ({
  availability: FREE,
  selectedIds,
  holdEndsAt: null,
  visitEndsAt: null,
  opensAt: null,
  notice: null,
  unanswered: null,
})
const nameOf = (id: number) => `G${id}`
const answer = (state: SaleState, next: Availability, now = 0) => receive(state, next, now, nameOf)

test('không có gì đổi thì trả về đúng trạng thái cũ, để khỏi vẽ lại', () => {
  const state = answer(start([1]), { ...holding([1]), held: [5, 6] })
  expect(answer(state, { ...holding([1], 596_300), held: [5, 6] }, 4000)).toBe(state)
  expect(answer(state, { ...holding([1], 596_000), held: [5, 7] }, 4000)).not.toBe(state)
})

test('đồng hồ lệch quá một giây so với backend thì chỉnh lại', () => {
  const state = answer(start([1]), holding([1]))
  expect(answer(state, holding([1], 300_000), 4000).holdEndsAt).toBe(304_000)
})

test('lượt chọn ghế của suất có hàng chờ chạy theo đồng hồ riêng', () => {
  const state = answer(start([]), { ...FREE, visitMsLeft: 600_000 })
  expect(state.visitEndsAt).toBe(600_000)
  expect(answer(state, { ...FREE, visitMsLeft: 596_300 }, 4000)).toBe(state)
  expect(answer(state, { ...FREE, visitMsLeft: 300_000 }, 4000).visitEndsAt).toBe(304_000)
  expect(answer(state, FREE, 4000).visitEndsAt).toBeNull()
})

test('giữ hay đổi ghế ở tab khác thì tab này đi theo, trừ khi đang chọn dở nhóm khác', () => {
  const state = answer(start([]), holding([1, 2]))
  expect(state.selectedIds).toEqual([1, 2])
  expect(answer(state, holding([3])).selectedIds).toEqual([3])
  expect(answer({ ...state, selectedIds: [1, 2, 4] }, holding([3])).selectedIds).toEqual([1, 2, 4])
})

test('trả tiền xong ở tab khác thì không nói là người khác lấy mất ghế', () => {
  const state = answer(start([1, 2]), holding([1, 2]))
  const bought = answer(state, { ...FREE, sold: [1, 2] }, 5000)
  expect(bought.notice).toMatch(/^Các ghế này đã được bán\. Nếu bạn vừa thanh toán/)
  expect(bought.selectedIds).toEqual([])
})

test('mất lượt giữ sớm hơn đồng hồ thì không nói là hết giờ', () => {
  const state = answer(start([1, 2]), holding([1, 2]))
  expect(answer(state, FREE, 5000).notice).toBe('Các ghế này không còn được giữ nữa.')
  const late = answer(state, { ...FREE, held: [2] }, 600_000)
  expect(late.notice).toMatch(/^Đã hết giờ giữ ghế.*Ghế G2 đã có người khác lấy\.$/)
  expect(late.selectedIds).toEqual([1])
})

test('đổi ghế không được thì nói rõ là ghế đang giữ vẫn còn', () => {
  const state = { ...answer(start([1]), holding([1])), selectedIds: [1, 2, 3] }
  const refused = refuse(state, new ApiError('/', 409, { seatIds: [2] }), [1, 2, 3], nameOf)
  expect(refused.selectedIds).toEqual([1, 3])
  expect(refused.notice).toBe(
    'Ghế G2 vừa có người khác lấy nên chưa đổi được. Các ghế đang giữ vẫn còn nguyên.',
  )
})

test('suất vừa ngừng bán thì khoá luôn, không chờ lần hỏi sau', () => {
  const refused = refuse(start([1]), new ApiError('/', 410), [1], nameOf)
  expect(refused.availability.onSale).toBe(false)
  expect(refused.notice).toContain('ngừng bán')
})

test('lỗi khác thì không đụng tới lựa chọn', () => {
  for (const [error, text] of [
    [new ApiError('/', 502), 'thử lại'],
    [new ApiError('/', 409), 'thử lại'],
    [new TypeError('mất mạng'), 'thử lại'],
  ] as const) {
    const refused = refuse(start([1]), error, [1], nameOf)
    expect(refused.selectedIds).toEqual([1])
    expect(refused.notice).toContain(text)
  }
})

test('mất câu trả lời mà backend đã giữ xong thì thôi báo lỗi, chưa giữ thì vẫn báo', () => {
  const cut = refuse(start([1, 2]), new TypeError('mất mạng'), [1, 2], nameOf)
  expect(answer(cut, FREE).notice).toMatch(/^Không gọi được máy chủ/)
  // Yêu cầu đi lạc một lúc mới tới nơi.
  const late = answer(answer(cut, FREE), holding([2, 1]))
  expect(late.notice).toBeNull()
  expect(late.unanswered).toBeNull()

  const swap = { ...answer(start([1]), holding([1])), selectedIds: [2] }
  const cutSwap = refuse(swap, new TypeError('mất mạng'), [2], nameOf)
  expect(answer(cutSwap, holding([1])).notice).toMatch(/^Không gọi được máy chủ/)
  expect(answer(cutSwap, holding([2])).notice).toBeNull()
})

test('mất câu trả lời lúc bỏ giữ mà đã bỏ xong thì không báo gì', () => {
  const cut = refuse(answer(start([1]), holding([1])), new TypeError('mất mạng'), [], nameOf)
  expect(answer(cut, holding([1])).notice).toMatch(/^Không gọi được máy chủ/)
  const released = answer(cut, FREE, 5000)
  expect(released.notice).toBeNull()
  expect(released.selectedIds).toEqual([1])

  // Hết giờ thật thì vẫn phải báo, và lần hỏi sau không được xoá mất dòng đó.
  const expired = answer(cut, FREE, 600_000)
  expect(expired.notice).toMatch(/^Đã hết giờ giữ ghế/)
  expect(answer(expired, FREE, 604_000).notice).toMatch(/^Đã hết giờ giữ ghế/)
})

test('vừa giữ hết giờ thì nói phải chờ bao lâu, và không bỏ lựa chọn', () => {
  const error = new ApiError('/', 409, { restingSeatIds: [2] }, 40)
  const refused = refuse(start([1, 2]), error, [1, 2], nameOf)
  expect(refused.notice).toMatch(/^Bạn vừa giữ hết giờ G2 .* Sau 40 giây mới giữ lại được/)
  expect(refused.selectedIds).toEqual([1, 2])
})

test('tới giờ mở bán thì báo, còn suất bị huỷ lúc đang chờ thì không', () => {
  const waiting: Availability = { ...FREE, onSale: false, opensInMs: 60_000 }
  const state = answer(start([1]), waiting)
  expect(state).toMatchObject({ opensAt: 60_000, notice: null })
  expect(answer(state, { ...waiting, opensInMs: 56_200 }, 4000)).toBe(state)
  expect(answer(state, FREE, 60_000)).toMatchObject({
    opensAt: null,
    notice: 'Đã mở bán, giữ ghế được rồi.',
  })
  expect(answer(state, { ...FREE, onSale: false }, 4000).notice).toBeNull()
})

test('bấm giữ khi chưa tới giờ mở bán thì nói đúng lý do, không bỏ lựa chọn', () => {
  const early = new ApiError('/', 409, { opensInMs: 500 })
  const refused = refuse(start([1]), early, [1], nameOf)
  expect(refused.notice).toBe('Suất này chưa tới giờ mở bán.')
  expect(refused.selectedIds).toEqual([1])
})
