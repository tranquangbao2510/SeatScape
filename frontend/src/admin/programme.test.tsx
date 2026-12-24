import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import type { Account } from '../account/account'
import { openPage } from '../openPage'
import type { ManagedEvent, Room } from './programme'

const ROOMS: Room[] = [
  {
    code: 'cinema',
    name: 'Rạp thử',
    seatCount: 6,
    sections: [{ code: 'MAIN', rows: ['A', 'B', 'C'] }],
    planPrices: [],
  },
  {
    code: 'yard',
    name: 'Sân thử',
    seatCount: 4,
    sections: [{ code: 'VIP', rows: ['A'] }],
    planPrices: [{ section: 'VIP', rows: [], price: 900_000 }],
  },
]

let account: Account | null
let event: ManagedEvent
let sent: { method: string; path: string; body: unknown }[]
/** Backend từ chối yêu cầu tiếp theo như thế này. */
let refusal: { status: number; detail?: string } | null

beforeEach(() => {
  account = { email: 'admin@example.com', role: 'ADMIN' }
  event = {
    id: 3,
    title: 'Phim thử',
    type: 'MOVIE',
    description: 'Mô tả',
    durationMinutes: 90,
    sessions: [
      {
        id: 8,
        venueCode: 'cinema',
        venueName: 'Rạp thử',
        startsAt: '2099-01-02T12:30:00Z',
        saleOpensAt: null,
        isOpen: true,
        prices: [
          { section: 'MAIN', rows: [], price: 50_000 },
          { section: 'MAIN', rows: ['B', 'C'], price: 70_000 },
        ],
        followsPlan: false,
        hasBuyers: false,
        soldSeats: 0,
        revenue: 0,
      },
    ],
  }
  sent = []
  refusal = null
  document.cookie = 'XSRF-TOKEN=ma-csrf'
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    if (path === '/api/auth/me') return Response.json({ user: account })
    if (init?.method) {
      const body = init.body ? (JSON.parse(init.body as string) as unknown) : null
      sent.push({ method: init.method, path, body })
      if (refusal) return Response.json({ detail: refusal.detail }, { status: refusal.status })
      if (init.method === 'DELETE') event = { ...event, sessions: [] }
      if (path.endsWith('/cancellation')) {
        event = { ...event, sessions: [] }
        return Response.json({ orders: 3, tickets: 5, refunded: 430_000 })
      }
    }
    if (path === '/api/admin/rooms') return Response.json(ROOMS)
    if (path === '/api/admin/events/3' && init?.method === 'PUT') {
      event = { ...event, ...(JSON.parse(init.body as string) as Partial<ManagedEvent>) }
    }
    return Response.json(event)
  })
})

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))

test('tạo sự kiện: thiếu gì nhắc nấy, đủ rồi thì tới trang thêm suất', async () => {
  openPage('/admin/events/new')
  await screen.findByRole('heading', { name: 'Tạo sự kiện' })
  type('Thời lượng (phút)', '1.5')
  press('Tạo sự kiện')
  expect(screen.getByText('Nhập tên sự kiện.')).toBeVisible()
  expect(screen.getByText(/^Nhập số phút/)).toBeVisible()
  expect(screen.getByText(/^Nhập vài câu/)).toBeVisible()
  expect(screen.getByLabelText('Tên sự kiện')).toHaveFocus()
  expect(sent).toEqual([])

  type('Tên sự kiện', ' Phim thử ')
  type('Thời lượng (phút)', '90')
  type('Giới thiệu', 'Mô tả')
  press('Tạo sự kiện')
  expect(await screen.findByRole('heading', { name: 'Suất sắp diễn' })).toBeVisible()
  expect(sent[0]).toEqual({
    method: 'POST',
    path: '/api/admin/events',
    body: { title: 'Phim thử', type: 'MOVIE', description: 'Mô tả', durationMinutes: 90 },
  })
})

test('sửa tên sự kiện thì tiêu đề trang đổi theo', async () => {
  openPage('/admin/events/3')
  await screen.findByRole('heading', { name: 'Phim thử' })
  type('Tên sự kiện', 'Tên khác')
  press('Lưu thông tin')
  expect(await screen.findByRole('status')).toHaveTextContent('Đã lưu.')
  expect(screen.getByRole('heading', { name: 'Tên khác' })).toBeVisible()
})

test('thêm nhiều suất một lúc, giá lấy sẵn từ suất đã có', async () => {
  openPage('/admin/events/3')
  fireEvent.click(await screen.findByRole('link', { name: 'Thêm suất' }))
  await screen.findByRole('heading', { name: 'Thêm suất' })
  expect(screen.getByLabelText('Cả phòng (đồng)')).toHaveValue(50_000)
  // 2/1/2099 là Thứ Sáu.
  type('Từ ngày', '2099-01-02')
  type('Tới ngày', '2099-01-04')
  fireEvent.click(screen.getByRole('checkbox', { name: 'Thứ Bảy' }))
  type(/^Giờ diễn/, '10h, 19:30')
  press('Thêm 4 suất')

  expect(await screen.findByRole('status')).toHaveTextContent('Đã thêm 4 suất.')
  expect(sent).toEqual([
    {
      method: 'POST',
      path: '/api/admin/events/3/sessions',
      body: {
        venueCode: 'cinema',
        startsAt: ['2099-01-02T10:00', '2099-01-02T19:30', '2099-01-04T10:00', '2099-01-04T19:30'],
        saleOpensAt: null,
        prices: [
          { section: 'MAIN', rows: [], price: 50_000 },
          { section: 'MAIN', rows: ['B', 'C'], price: 70_000 },
        ],
      },
    },
  ])
})

test('sân tự chỉnh thì theo giá của sơ đồ, bỏ tick mới đặt giá riêng', async () => {
  openPage('/admin/events/3/sessions/8')
  await screen.findByRole('heading', { name: 'Sửa suất' })
  expect(screen.getByLabelText('Ngày')).toHaveValue('2099-01-02')
  expect(screen.getByLabelText('Giờ diễn')).toHaveValue('19:30')
  type('Phòng', 'yard')
  expect(screen.getByText(/^VIP 900\.000/)).toBeVisible()
  fireEvent.click(screen.getByRole('checkbox', { name: /^Theo giá trong sơ đồ sân/ }))
  type('VIP (đồng)', '')
  press('Lưu suất')
  expect(screen.getByText('Nhập giá vé.')).toBeVisible()
  type('VIP (đồng)', '10000')
  press('Lưu suất')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]).toEqual({
    method: 'PUT',
    path: '/api/admin/sessions/8',
    body: {
      venueCode: 'yard',
      startsAt: '2099-01-02T19:30',
      saleOpensAt: null,
      prices: [{ section: 'VIP', rows: [], price: 10_000 }],
    },
  })
})

test('phòng bận thì nói vì sao, giữ nguyên những gì đã nhập', async () => {
  refusal = { status: 409, detail: 'Rạp thử đã có Phim khác từ 19:00.' }
  openPage('/admin/events/3/sessions/8')
  await screen.findByRole('heading', { name: 'Sửa suất' })
  type('Giờ diễn', '20:00')
  press('Lưu suất')
  expect(await screen.findByRole('alert')).toHaveTextContent('Rạp thử đã có Phim khác từ 19:00.')
  expect(screen.getByLabelText('Giờ diễn')).toHaveValue('20:00')
  expect(screen.getByRole('button', { name: 'Lưu suất' })).toBeEnabled()
})

test('đã có người mua thì chỉ sửa được giá, không xoá được', async () => {
  event.sessions[0]!.hasBuyers = true
  openPage('/admin/events/3/sessions/8')
  await screen.findByRole('heading', { name: 'Sửa suất' })
  for (const label of ['Phòng', 'Ngày', 'Giờ diễn']) {
    expect(screen.getByLabelText(label)).toBeDisabled()
  }
  expect(screen.queryByRole('button', { name: 'Xoá suất này' })).not.toBeInTheDocument()
  type('Cả phòng (đồng)', '60000')
  fireEvent.click(screen.getByRole('button', { name: 'Bỏ giá riêng của hàng B tới C' }))
  press('Lưu suất')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]!.body).toMatchObject({
    startsAt: '2099-01-02T19:30',
    prices: [{ section: 'MAIN', rows: [], price: 60_000 }],
  })
})

test('hẹn giờ mở bán: thiếu hay sai thì nhắc, suất thêm sau lấy sẵn giờ đã hẹn', async () => {
  openPage('/admin/events/3/sessions/new')
  await screen.findByRole('heading', { name: 'Thêm suất' })
  type('Từ ngày', '2099-01-05')
  type(/^Giờ diễn/, '19:30')
  fireEvent.click(screen.getByRole('checkbox', { name: /^Hẹn giờ mở bán/ }))
  press('Thêm 1 suất')
  expect(screen.getByText('Nhập một giờ, ví dụ 10:00.')).toBeVisible()
  expect(screen.getByLabelText('Giờ mở bán')).toHaveFocus()
  type('Ngày mở bán', '2099-01-05')
  type('Giờ mở bán', '19:30')
  press('Thêm 1 suất')
  expect(screen.getByText('Giờ mở bán phải trước giờ diễn.')).toBeVisible()
  type('Ngày mở bán', '2020-01-05')
  press('Thêm 1 suất')
  expect(screen.getByText(/^Giờ này đã qua rồi/)).toBeVisible()
  type('Ngày mở bán', '2099-01-03')
  type('Giờ mở bán', '10h')
  event.sessions[0]!.saleOpensAt = '2099-01-01T03:00:00Z'
  event.sessions[0]!.isOpen = false
  press('Thêm 1 suất')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]!.body).toMatchObject({ saleOpensAt: '2099-01-03T10:00' })

  expect(await screen.findByText(/^Mở bán 10:00, Thứ Năm/)).toBeVisible()
  fireEvent.click(screen.getByRole('link', { name: 'Thêm suất' }))
  await screen.findByRole('heading', { name: 'Thêm suất' })
  expect(screen.getByLabelText('Ngày mở bán')).toHaveValue('2099-01-01')
  expect(screen.getByLabelText('Giờ mở bán')).toHaveValue('10:00')
})

test('giờ mở bán đã qua thì vẫn sửa giá được, và gửi lại đúng giờ cũ', async () => {
  Object.assign(event.sessions[0]!, { saleOpensAt: '2020-01-01T03:00:00Z', hasBuyers: true })
  openPage('/admin/events/3/sessions/8')
  await screen.findByRole('heading', { name: 'Sửa suất' })
  expect(screen.getByLabelText('Ngày mở bán')).toBeDisabled()
  type('Cả phòng (đồng)', '60000')
  press('Lưu suất')
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]!.body).toMatchObject({ saleOpensAt: '2020-01-01T10:00' })
})

test('xoá suất thì về trang sự kiện, không còn suất đó', async () => {
  openPage('/admin/events/3/sessions/8')
  await screen.findByRole('heading', { name: 'Sửa suất' })
  press('Xoá suất này')
  expect(await screen.findByRole('status')).toHaveTextContent('Đã xoá suất 19:30')
  expect(within(screen.getByRole('main')).getByText(/^Chưa có suất nào/)).toBeVisible()
})

test('nhân viên soát vé không vào được', async () => {
  account = { email: 'binh@example.com', role: 'STAFF' }
  openPage('/admin/events/3')
  await waitFor(() => expect(screen.queryByText('Phim thử')).not.toBeInTheDocument())
  expect(await screen.findByRole('heading')).not.toHaveTextContent('Phim thử')
})

describe('huỷ suất', () => {
  beforeEach(() => {
    const [session] = event.sessions
    event.sessions = [{ ...session!, hasBuyers: true, soldSeats: 4, revenue: 380_000 }]
  })

  test('phải ghi lý do, xong thì báo đúng số tiền backend đã hoàn', async () => {
    openPage('/admin/events/3/sessions/8')
    await screen.findByRole('heading', { name: 'Sửa suất' })
    expect(screen.queryByRole('button', { name: 'Xoá suất này' })).not.toBeInTheDocument()
    press('Huỷ suất này')
    expect(screen.getByText(/^Đã bán 4 vé, sẽ hoàn 380\.000/)).toBeVisible()
    type(/^Lý do/, '   ')
    press('Huỷ suất và hoàn tiền')
    expect(screen.getByText('Nhập lý do để khách biết.')).toBeVisible()
    expect(sent).toEqual([])

    type(/^Lý do/, ' Ca sĩ bị ốm ')
    press('Huỷ suất và hoàn tiền')
    // Có người vừa mua thêm một vé sau khi trang này tải xong.
    expect(await screen.findByRole('status')).toHaveTextContent(
      /^Đã huỷ suất 19:30, Thứ Sáu, 02\/01\/2099\. Đã hoàn 430\.000\s₫ \(mô phỏng\) cho 5 vé\.$/,
    )
    expect(sent).toEqual([
      {
        method: 'POST',
        path: '/api/admin/sessions/8/cancellation',
        body: { reason: 'Ca sĩ bị ốm' },
      },
    ])
  })

  test('bấm nhầm thì thôi được, bị từ chối thì nói vì sao', async () => {
    openPage('/admin/events/3/sessions/8')
    await screen.findByRole('heading', { name: 'Sửa suất' })
    press('Huỷ suất này')
    press('Không huỷ')
    expect(screen.queryByLabelText(/^Lý do/)).not.toBeInTheDocument()

    press('Huỷ suất này')
    type(/^Lý do/, 'Hỏng loa')
    refusal = { status: 409, detail: 'Suất này đã diễn rồi.' }
    press('Huỷ suất và hoàn tiền')
    expect(await screen.findByRole('alert')).toHaveTextContent('Suất này đã diễn rồi.')
    expect(screen.getByLabelText(/^Lý do/)).toHaveValue('Hỏng loa')
  })
})
