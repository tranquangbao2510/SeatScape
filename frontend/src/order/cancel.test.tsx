import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Account } from '../account/account'
import { openPage } from '../openPage'
import type { Order, OrderWithTickets, Ticket } from './orders'

const ORDER: Order = {
  id: 5,
  email: 'an@example.com',
  title: 'Phim thử',
  venueName: 'Phòng thử',
  startsAt: '2099-12-26T12:30:00Z',
  status: 'PAID',
  originalTotal: 200_000,
  discount: 20_000,
  discountCode: 'TET',
  total: 180_000,
  refunded: 0,
  cancelReason: null,
  createdAt: '2099-12-20T12:30:00Z',
  seats: [
    { section: 'MAIN', row: 'A', number: 1 },
    { section: 'MAIN', row: 'A', number: 2 },
  ],
}
const TICKETS: Ticket[] = ORDER.seats.map((seat, i) => ({
  id: 31 + i,
  seat,
  price: 100_000,
  discount: 10_000,
  qrToken: `ma-${31 + i}`,
  usedAt: null,
}))

let account: Account | null
let data: OrderWithTickets
let sent: unknown[]
/** Backend trả lời lần huỷ tiếp theo như thế này, `null` là mất mạng. */
let refusal: { status: number; reason?: string } | null | undefined

/** Làm như backend: vé đã huỷ thì bỏ qua, hết vé thì đơn đã huỷ. */
function cancel(ids: number[]) {
  const gone = data.tickets.filter(({ id }) => ids.includes(id))
  const tickets = data.tickets.filter((it) => !gone.includes(it))
  const refund = gone.reduce((sum, { price, discount }) => sum + price - discount, 0)
  const { order } = data
  data = {
    ...data,
    order: {
      ...order,
      status: tickets.length ? 'PAID' : 'CANCELLED',
      refunded: order.refunded + refund,
      seats: tickets.length ? tickets.map(({ seat }) => seat) : ORDER.seats,
    },
    tickets,
    cancelledTickets: [
      ...data.cancelledTickets,
      ...gone.map(({ id, seat, price, discount }) => ({
        id,
        seat,
        refund: price - discount,
        cancelledAt: '2099-12-21T03:05:00Z',
      })),
    ],
  }
}

beforeEach(() => {
  account = { email: 'an@example.com', role: 'USER' }
  data = {
    order: ORDER,
    tickets: TICKETS,
    cancelledTickets: [],
    cancelBy: '2099-12-26T10:30:00Z',
    canCancel: true,
  }
  sent = []
  refusal = undefined
  document.cookie = 'XSRF-TOKEN=ma-csrf'
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    if (path === '/api/auth/me') return Response.json({ user: account })
    if (path === '/api/orders/me') return Response.json([data.order])
    if (path === '/api/orders/5') return Response.json(data)
    if (path === '/api/orders/5/cancellations') {
      const { ticketIds } = JSON.parse(init!.body as string) as { ticketIds: number[] }
      sent.push(ticketIds)
      if (refusal === null) throw new TypeError('mất mạng')
      if (refusal) return Response.json({ reason: refusal.reason }, { status: refusal.status })
      cancel(ticketIds)
      return Response.json(data)
    }
    return new Response(null, { status: 404 })
  })
})

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const tick = (name: string | RegExp) => fireEvent.click(screen.getByRole('checkbox', { name }))
const openForm = async () => fireEvent.click(await screen.findByRole('button', { name: 'Huỷ vé' }))

test('huỷ một vé trong hai: hoàn đúng tiền đã trả, vé kia còn nguyên, rồi huỷ nốt', async () => {
  openPage('/orders/5')
  expect(await screen.findByText(/^Tự huỷ được tới 17:30, Thứ Bảy, 26\/12\/2099/)).toBeVisible()
  await openForm()
  press('Huỷ vé')
  expect(screen.getByRole('alert')).toHaveTextContent('Chọn vé muốn huỷ đã.')
  expect(sent).toEqual([])

  tick(/^Ghế A1, 90\.000/)
  press(/^Huỷ 1 vé, hoàn 90\.000/)
  const status = await screen.findByText(/^Đã huỷ vé ghế A1, hoàn 90\.000\s₫ \(mô phỏng\)\.$/)
  expect(status).toHaveFocus()
  expect(sent).toEqual([[31]])
  expect(screen.queryByTitle('Mã QR của vé ghế A1')).not.toBeInTheDocument()
  expect(screen.getByTitle('Mã QR của vé ghế A2')).toBeInTheDocument()
  const cancelled = screen.getByRole('heading', { name: 'Vé đã huỷ' }).parentElement!
  expect(within(cancelled).getByRole('listitem')).toHaveTextContent(
    /^Ghế A1, vé số 31: hoàn 90\.000\s₫ lúc 10:05, Thứ Hai/,
  )
  expect(screen.getByText(/^Đơn số 5/)).toHaveTextContent(/tổng cộng 180\.000.*đã hoàn 90\.000/)

  // Còn một vé thì không bắt chọn nữa.
  press('Huỷ vé')
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  press(/^Huỷ 1 vé/)
  expect(await screen.findByText('Bạn đã huỷ hết vé của đơn này.')).toBeVisible()
  expect(sent).toEqual([[31], [32]])
  expect(screen.getByText(/^Đã hoàn 180\.000/)).toHaveTextContent('Mã TET được trả lại lượt dùng.')
  expect(screen.queryByRole('button', { name: 'Huỷ vé' })).not.toBeInTheDocument()
})

test('đổi ý thì không gửi gì, mở lại thì phải chọn lại', async () => {
  openPage('/orders/5')
  await openForm()
  tick(/^Ghế A1/)
  press('Không huỷ')
  await openForm()
  expect(screen.getByRole('checkbox', { name: /^Ghế A1/ })).not.toBeChecked()
  expect(sent).toEqual([])
})

test('vé đã vào cửa thì không huỷ được, vé còn lại thì được', async () => {
  data.tickets = [{ ...TICKETS[0]!, usedAt: '2099-12-26T12:00:00Z' }, TICKETS[1]!]
  openPage('/orders/5')
  await openForm()
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  press(/^Huỷ 1 vé/)
  await screen.findByText(/^Đã huỷ vé ghế A2/)
  expect(sent).toEqual([[32]])
  expect(screen.queryByRole('button', { name: 'Huỷ vé' })).not.toBeInTheDocument()
})

test('vé bị quét đúng lúc bấm huỷ thì nói rõ và tải lại đơn', async () => {
  openPage('/orders/5')
  await openForm()
  tick(/^Ghế A1/)
  refusal = { status: 409, reason: 'USED' }
  data = { ...data, tickets: [{ ...TICKETS[0]!, usedAt: '2099-12-26T12:00:00Z' }, TICKETS[1]!] }
  press(/^Huỷ 1 vé/)
  expect(await screen.findByRole('alert')).toHaveTextContent(/^Có vé vừa được quét ở cửa/)
  expect(await screen.findByText('Đã dùng')).toBeVisible()
})

test('quá hạn đúng lúc bấm huỷ thì nói rõ, và không còn nút huỷ', async () => {
  openPage('/orders/5')
  await openForm()
  tick(/^Ghế A1/)
  refusal = { status: 409, reason: 'TOO_LATE' }
  data = { ...data, canCancel: false }
  press(/^Huỷ 1 vé/)
  expect(await screen.findByText(/^Đã quá hạn tự huỷ vé, hạn là 17:30/)).toBeVisible()
  expect(screen.getByRole('alert')).toHaveTextContent('Không kịp huỷ, chưa vé nào bị huỷ.')
  expect(screen.queryByRole('button', { name: /^Huỷ/ })).not.toBeInTheDocument()
})

test('mất mạng thì gửi lại đúng các vé đó', async () => {
  openPage('/orders/5')
  await openForm()
  tick(/^Ghế A1/)
  refusal = null
  press(/^Huỷ 1 vé/)
  expect(await screen.findByRole('alert')).toHaveTextContent(/^Chưa biết đã huỷ được chưa/)
  // Backend đã huỷ xong từ lần trước, nên lần này chỉ trả về đơn.
  cancel([31])
  refusal = undefined
  press(/^Huỷ 1 vé/)
  await screen.findByText(/^Đã huỷ vé ghế A1/)
  expect(sent).toEqual([[31], [31]])
  expect(screen.getByText(/^Đơn số 5/)).toHaveTextContent(/đã hoàn 90\.000/)
})

test('hết phiên lúc bấm huỷ thì phải đăng nhập lại', async () => {
  openPage('/orders/5')
  await openForm()
  tick(/^Ghế A1/)
  account = null
  refusal = { status: 401 }
  press(/^Huỷ 1 vé/)
  expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeVisible()
})

test('đã diễn rồi thì không nhắc gì tới huỷ vé', async () => {
  data = { ...data, order: { ...ORDER, startsAt: '2020-01-01T12:30:00Z' }, canCancel: false }
  openPage('/orders/5')
  await screen.findByRole('heading', { name: 'Vé của bạn' })
  expect(screen.queryByText(/huỷ vé/i)).not.toBeInTheDocument()
})

test('ban tổ chức huỷ suất: đơn ghi lý do và tiền hoàn, danh sách vé để riêng một nhóm', async () => {
  cancel([31, 32])
  data = { ...data, order: { ...data.order, cancelReason: 'Ca sĩ bị ốm' } }
  openPage('/account')
  const group = await screen.findByRole('heading', { name: 'Vé đã huỷ' })
  const row = within(group.nextElementSibling as HTMLElement).getByRole('link')
  expect(row).toHaveTextContent(/Ban tổ chức huỷ suất, hoàn 180\.000\s₫ \(mô phỏng\)/)
  expect(screen.queryByText('Không có tiền nào bị trừ.')).not.toBeInTheDocument()

  fireEvent.click(row)
  const heading = await screen.findByText(/^Ban tổ chức đã huỷ suất diễn này/)
  expect(heading.parentElement).toHaveTextContent('Lý do: Ca sĩ bị ốm')
  expect(screen.queryByText('Bạn đã huỷ hết vé của đơn này.')).not.toBeInTheDocument()
})

test('huỷ bớt vé thì danh sách ghi số tiền còn lại', async () => {
  cancel([31])
  openPage('/account')
  const row = await screen.findByRole('link', { name: /Phim thử/ })
  await waitFor(() => expect(row).toHaveTextContent(/Ghế A2, 90\.000/))
  expect(screen.queryByRole('heading', { name: 'Vé đã huỷ' })).not.toBeInTheDocument()
})
