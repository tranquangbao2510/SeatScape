import { getJson, post, put } from '../api'

export type DiscountKind = 'PERCENT' | 'AMOUNT'

export type NewDiscount = {
  code: string
  kind: DiscountKind
  /** Số phần trăm hoặc số đồng, tuỳ `kind`. */
  value: number
  /** Dùng được tới hết ngày này theo giờ Việt Nam, ví dụ "2027-01-31". */
  lastDay: string
  maxUses: number
}

export type DiscountCode = NewDiscount & {
  id: number
  /** Số đơn đã trả tiền có dùng mã này. */
  used: number
  isStopped: boolean
  isExpired: boolean
}

const DISCOUNTS = '/api/admin/discounts'

export const fetchDiscounts = (_: null, signal: AbortSignal) =>
  getJson<DiscountCode[]>(DISCOUNTS, signal)

/** Cả hai hàm dưới trả về danh sách mới. */
export const createDiscount = async (discount: NewDiscount) =>
  (await (await post(DISCOUNTS, discount)).json()) as DiscountCode[]

export const setDiscountStopped = async (id: number, isStopped: boolean) =>
  (await (await put(`${DISCOUNTS}/${id}/stopped`, { isStopped })).json()) as DiscountCode[]
