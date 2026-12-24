import { getJson, post } from '../api'
import type { Hold } from '../event/holds'
import { seatCode } from '../venue/seatSelection'
import type { Offer } from './discounts'

export type OrderedSeat = { section: string; row: string; number: number }

export type Order = {
  id: number
  email: string
  title: string
  venueName: string
  startsAt: string
  status: keyof typeof ORDER_STATUS
  /** Tiền vé khi chưa giảm. */
  originalTotal: number
  discount: number
  /** `null` nếu không dùng mã giảm giá. */
  discountCode: string | null
  /** Số tiền đã trả lúc mua, đã trừ phần giảm. */
  total: number
  /** Đã hoàn bao nhiêu cho các vé bị huỷ, nằm trong `total`. */
  refunded: number
  /** Đơn mất vé vì ban tổ chức huỷ cả suất thì đây là lý do. Tự huỷ hết từ trước thì là `null`. */
  cancelReason: string | null
  createdAt: string
  /** Các ghế định mua, kể cả khi không trả được tiền. Huỷ bớt vài vé thì chỉ còn các ghế chưa huỷ. */
  seats: OrderedSeat[]
}

export type Ticket = {
  id: number
  seat: OrderedSeat
  /** Giá khi chưa giảm. */
  price: number
  /** Phần được giảm của vé này. */
  discount: number
  /** Nội dung mã QR, một chuỗi ngẫu nhiên. */
  qrToken: string
  /** Lúc được quét cho vào, `null` nếu chưa dùng. */
  usedAt: string | null
}

export type CancelledTicket = {
  id: number
  seat: OrderedSeat
  refund: number
  cancelledAt: string
}

export type OrderWithTickets = {
  order: Order
  /** Các vé còn dùng được, rỗng nếu chưa trả tiền được hoặc đã huỷ hết. */
  tickets: Ticket[]
  cancelledTickets: CancelledTicket[]
  /** Tự huỷ vé được tới lúc nào. */
  cancelBy: string
  /** Bây giờ còn tự huỷ được không. */
  canCancel: boolean
}

export const ORDER_STATUS = {
  PENDING: 'Chờ thanh toán',
  PAID: 'Đã thanh toán',
  FAILED: 'Thanh toán lỗi',
  EXPIRED: 'Quá hạn',
  CANCELLED: 'Đã huỷ',
}

/** Ví dụ "A1, A2". Ghế của đơn hỏng có thể đã bị bỏ khỏi phòng, khi đó không còn tên. */
export const seatCodes = (seats: OrderedSeat[]) =>
  seats.map(seatCode).join(', ') || 'không còn trong phòng'

export const fetchMyOrders = (_: null, signal: AbortSignal) =>
  getJson<Order[]>('/api/orders/me', signal)

export const fetchOrder = (id: string, signal: AbortSignal) =>
  getJson<OrderWithTickets>(`/api/orders/${encodeURIComponent(id)}`, signal)

/** Chưa nối với cổng thanh toán nào, nên người mua tự chọn lần trả tiền này ra sao. */
export type SimulatedPayment = 'SUCCESS' | 'DECLINED' | 'TIMED_OUT'

/**
 * Mã của một lần trả tiền. Gửi lại cùng mã thì backend trả về đúng đơn cũ. Không dùng
 * `crypto.randomUUID`, vì mở app qua `http://` từ điện thoại thì trình duyệt không có hàm đó.
 */
export const newPaymentKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')

const TIMEOUT_MS = 15_000

/** Bị từ chối hay quá hạn cũng là một câu trả lời, xem `status` của đơn. */
export async function buy(
  sessionId: number,
  { seatIds, total }: Hold,
  idempotencyKey: string,
  simulatedPayment: SimulatedPayment,
  offer: Offer | null,
): Promise<OrderWithTickets> {
  const response = await post(
    '/api/orders',
    {
      sessionId,
      seatIds,
      total: offer?.total ?? total,
      discountCode: offer?.code ?? null,
      idempotencyKey,
      simulatedPayment,
    },
    AbortSignal.timeout(TIMEOUT_MS),
  )
  return (await response.json()) as OrderWithTickets
}

/** Huỷ vài vé hoặc cả đơn. Gửi lại vé đã huỷ thì không hoàn tiền thêm lần nữa. */
export async function cancelTickets(
  orderId: number,
  ticketIds: readonly number[],
): Promise<OrderWithTickets> {
  const response = await post(
    `/api/orders/${orderId}/cancellations`,
    { ticketIds },
    AbortSignal.timeout(TIMEOUT_MS),
  )
  return (await response.json()) as OrderWithTickets
}
