import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { openPage } from '../openPage'
import type { DiscountCode, NewDiscount } from './discounts'

let discounts: DiscountCode[]
/** Backend từ chối lần tạo tiếp theo bằng mã lỗi này. */
let refusal: number | null
let created: NewDiscount[]

const OLD: DiscountCode = {
  id: 1,
  code: 'NOEL',
  kind: 'AMOUNT',
  value: 20_000,
  lastDay: '2026-12-31',
  maxUses: 50,
  used: 3,
  isStopped: false,
  isExpired: false,
}

beforeEach(() => {
  discounts = [OLD]
  refusal = null
  created = []
  document.cookie = 'XSRF-TOKEN=ma-csrf'
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    if (path === '/api/auth/me') {
      return Response.json({ user: { email: 'admin@example.com', role: 'ADMIN' } })
    }
    if (path === '/api/admin/discounts/1/stopped') {
      const change = JSON.parse(init!.body as string) as { isStopped: boolean }
      discounts = discounts.map((it) => (it.id === 1 ? { ...it, ...change } : it))
    } else if (path !== '/api/admin/discounts') return new Response(null, { status: 404 })
    if (init?.method === 'POST') {
      if (refusal) return Response.json({}, { status: refusal })
      const discount = JSON.parse(init.body as string) as NewDiscount
      created.push(discount)
      discounts = [{ ...OLD, ...discount, id: 2, used: 0 }, ...discounts]
    }
    return Response.json(discounts)
  })
})

async function create() {
  const fill = (label: RegExp, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  await screen.findByRole('heading', { name: 'Mã giảm giá' })
  fill(/^Mã,/, ' tet2027 ')
  fill(/^Giảm bao nhiêu phần trăm/, '15')
  fill(/^Dùng tới hết ngày/, '2099-01-31')
  fireEvent.click(screen.getByRole('button', { name: 'Tạo mã' }))
}

test('tạo mã thì mã nằm đầu bảng, các ô về trống', async () => {
  openPage('/admin/discounts')
  await create()
  expect(await screen.findByRole('status')).toHaveTextContent('Đã tạo mã TET2027.')
  expect(created).toEqual([
    { code: 'TET2027', kind: 'PERCENT', value: 15, lastDay: '2099-01-31', maxUses: 100 },
  ])
  const [, first, second] = screen.getAllByRole('row')
  expect(first).toHaveTextContent(/TET2027.*15%.*0 trên 100 lượt.*31\/01\/2099/)
  expect(second).toHaveTextContent(/NOEL.*20\.000\s₫.*3 trên 50 lượt/)
  expect(screen.getByLabelText(/^Mã,/)).toHaveValue('')
})

test.each([
  [409, /^Đã có mã này rồi/],
  [400, /^Có ô điền chưa đúng/],
  [502, /^Không gọi được máy chủ/],
])('bị từ chối với mã %i thì nói vì sao, giữ nguyên các ô', async (status, reason) => {
  refusal = status
  openPage('/admin/discounts')
  await create()
  expect(await screen.findByRole('alert')).toHaveTextContent(reason)
  expect(screen.getByLabelText(/^Mã,/)).toHaveValue(' tet2027 ')
})

test('ngừng mã rồi mở lại', async () => {
  openPage('/admin/discounts')
  fireEvent.click(await screen.findByRole('button', { name: 'Ngừng mã NOEL' }))
  const again = await screen.findByRole('button', { name: 'Mở lại mã NOEL' })
  expect(screen.getByRole('rowheader', { name: /NOEL/ })).toHaveTextContent('Đã ngừng')
  fireEvent.click(again)
  expect(await screen.findByText('Đã mở lại mã NOEL.')).toBeInTheDocument()
  expect(screen.getByRole('rowheader', { name: 'NOEL' })).toBeInTheDocument()
})

test('mã hết hạn hay hết lượt thì ghi rõ', async () => {
  discounts = [
    { ...OLD, id: 3, code: 'HETHAN', isExpired: true },
    { ...OLD, id: 4, code: 'HETLUOT', used: 50 },
  ]
  openPage('/admin/discounts')
  const table = await screen.findByRole('table')
  expect(within(table).getByRole('rowheader', { name: /HETHAN/ })).toHaveTextContent('Hết hạn')
  expect(within(table).getByRole('rowheader', { name: /HETLUOT/ })).toHaveTextContent('Hết lượt')
})
