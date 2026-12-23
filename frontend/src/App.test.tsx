import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Account } from './account/account'
import type { EventDetail, SeatOffer, SessionDetail } from './event/events'
import { openPage } from './openPage'
import { cinemaLayout } from './venue/testLayout'

// jsdom không vẽ được 3D nên trang chọn ghế mở bằng sơ đồ.
vi.mock('./venue/hasWebGL', () => ({ hasWebGL: () => false }))

const EVENT: EventDetail = {
  id: 7,
  title: 'Phim thử',
  type: 'MOVIE',
  description: 'Mô tả phim',
  durationMinutes: 100,
  sessions: [
    {
      id: 1,
      startsAt: '2026-12-26T07:00:00Z',
      venueName: 'Phòng thử',
      minPrice: 50_000,
      maxPrice: 80_000,
      availableSeats: 6,
    },
    {
      id: 2,
      // 1 giờ sáng ngày 27 ở Việt Nam, dù theo UTC vẫn là ngày 26.
      startsAt: '2026-12-26T18:00:00Z',
      venueName: 'Phòng thử',
      minPrice: 50_000,
      maxPrice: 80_000,
      availableSeats: 6,
    },
  ],
}
const { sessions, ...info } = EVENT
const SESSION: SessionDetail = {
  id: 1,
  eventId: 7,
  title: EVENT.title,
  type: 'MOVIE',
  venueName: 'Phòng thử',
  startsAt: sessions[0]!.startsAt,
  onSale: true,
}
const LAYOUT = cinemaLayout(3)
const OFFERS: SeatOffer[] = LAYOUT.seats.map(({ id, row }) => ({
  seatId: id,
  price: row === 'C' ? 80_000 : 50_000,
  status: 'AVAILABLE',
}))

const PASSWORD = 'mat-khau-dung'

/** Backend giả, nhớ ai đang đăng nhập. */
let account: Account | null
let role: Account['role']
let session: SessionDetail
let adminStatus: number
let requests: { path: string; init: RequestInit | undefined }[]

const posts = () => requests.filter(({ init }) => init?.method === 'POST').map(({ path }) => path)

beforeEach(() => {
  account = null
  role = 'USER'
  session = SESSION
  adminStatus = 200
  requests = []
  document.cookie = 'XSRF-TOKEN=ma-csrf'
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      requests.push({ path, init })
      if (init?.method === 'POST') {
        const { headers } = init as { headers: Record<string, string> }
        if (headers['X-XSRF-TOKEN'] !== 'ma-csrf') return new Response(null, { status: 403 })
      }
      switch (path) {
        case '/api/auth/me':
          return Response.json({ user: account })
        case '/api/auth/register': {
          const { email } = JSON.parse(init!.body as string) as { email: string }
          return new Response(null, { status: email.startsWith('trung') ? 409 : 201 })
        }
        case '/api/auth/login': {
          const form = init!.body as URLSearchParams
          if (form.get('password') !== PASSWORD) return new Response(null, { status: 401 })
          account = { email: form.get('email')!, role }
          return Response.json(account)
        }
        case '/api/auth/logout':
          account = null
          return new Response(null, { status: 204 })
        case '/api/events':
          return Response.json([
            { ...info, nextStartsAt: SESSION.startsAt, sessionCount: 2, minPrice: 50_000 },
          ])
        case '/api/events/7':
          return Response.json(EVENT)
        case '/api/sessions/1':
          return Response.json(session)
        case '/api/sessions/1/layout':
          return Response.json(LAYOUT)
        case '/api/sessions/1/availability':
          return Response.json(OFFERS)
        case '/api/admin/sessions':
          if (adminStatus !== 200) return new Response(null, { status: adminStatus })
          return Response.json([
            {
              ...SESSION,
              status: 'ON_SALE',
              availableSeats: 4,
              heldSeats: 1,
              soldSeats: 1,
              revenue: 80_000,
            },
          ])
        case '/api/admin/orders':
          return Response.json([])
        default:
          return new Response(null, { status: 404 })
      }
    }),
  )
})

const clickLink = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole('link', { name }))

function fillIn(email: string, password: string, button: string) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: button }))
}

test('đi từ danh sách sự kiện tới sơ đồ ghế của một suất, thấy giá từng ghế', async () => {
  openPage('/')
  await clickLink('Phim thử')

  expect(await screen.findByText('Mô tả phim')).toBeInTheDocument()
  const late = screen.getByRole('heading', { name: 'Chủ Nhật, 27/12/2026' }).parentElement!
  expect(within(late).getByRole('link')).toHaveTextContent('01:00')
  await clickLink(/14:00/)

  expect(await screen.findByRole('heading', { name: 'Phim thử' })).toBeInTheDocument()
  expect(screen.getByText(/14:00, Thứ Bảy, 26\/12\/2026, Phòng thử/)).toBeInTheDocument()
  expect(screen.getByText(/Giá vé: 50\.000\s₫ đến 80\.000\s₫/)).toBeInTheDocument()

  fireEvent.click(screen.getByRole('gridcell', { name: /^Hàng A, ghế 1, 89 điểm, 50\.000/ }))
  fireEvent.click(screen.getByRole('gridcell', { name: /^Hàng C, ghế 2, 89 điểm, 80\.000/ }))
  expect(screen.getByText(/Đang chọn 2 ghế: 130\.000\s₫/)).toBeInTheDocument()
  expect(screen.getByText(/^Giá vé: 80\.000\s₫$/)).toBeInTheDocument()
})

test('suất đã bắt đầu thì trang chọn ghế nói rõ là ngừng bán', async () => {
  session = { ...SESSION, onSale: false }
  openPage('/sessions/1')
  expect(await screen.findByText('Suất này đã ngừng bán.')).toBeInTheDocument()
})

test('sự kiện, suất hay địa chỉ không có thật thì có đường quay về', async () => {
  const router = openPage('/events/99')
  expect(await screen.findByText('Không tìm thấy sự kiện')).toBeInTheDocument()
  await router.navigate('/sessions/99')
  expect(await screen.findByText('Không tìm thấy suất diễn')).toBeInTheDocument()
  await router.navigate('/khong-co')
  expect(await screen.findByText('Không có trang này')).toBeInTheDocument()
  await clickLink('Về trang sự kiện')
  expect(await screen.findByRole('heading', { name: 'Đang mở bán' })).toBeInTheDocument()
})

test('đăng ký thì vào luôn tài khoản mới, đăng xuất thì về trang đăng nhập', async () => {
  const router = openPage('/')
  await clickLink('Đăng nhập')
  await clickLink('Tạo tài khoản')
  fillIn('an@example.com', PASSWORD, 'Tạo tài khoản')

  await clickLink('Tài khoản')
  expect(await screen.findByText('Đang đăng nhập bằng an@example.com.')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Trang quản trị' })).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }))
  expect(await screen.findByRole('link', { name: 'Đăng nhập' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/login')
  expect(posts()).toEqual(['/api/auth/register', '/api/auth/login', '/api/auth/logout'])
})

test('đăng nhập sai hoặc email đã dùng thì báo lý do và cho thử lại', async () => {
  const router = openPage('/login')
  await screen.findByRole('heading', { name: 'Đăng nhập' })
  fillIn('an@example.com', 'mat-khau-sai', 'Đăng nhập')
  expect(await screen.findByRole('alert')).toHaveTextContent('Email hoặc mật khẩu không đúng.')
  expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeEnabled()

  await router.navigate('/register')
  await screen.findByRole('heading', { name: 'Tạo tài khoản' })
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  fillIn('trung@example.com', PASSWORD, 'Tạo tài khoản')
  expect(await screen.findByRole('alert')).toHaveTextContent('Email này đã có tài khoản')
  expect(posts()).not.toContain('/api/auth/logout')
})

test('khách vào trang quản trị thì phải đăng nhập, xong thì về đúng trang đó', async () => {
  role = 'ADMIN'
  const router = openPage('/admin')
  await screen.findByRole('heading', { name: 'Đăng nhập' })
  expect(requests.map(({ path }) => path)).not.toContain('/api/admin/sessions')
  fillIn('admin@example.com', PASSWORD, 'Đăng nhập')

  expect(await screen.findByRole('heading', { name: 'Quản trị' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/admin')
  expect(screen.getByText('Chưa có đơn nào.')).toBeInTheDocument()
  const row = screen.getByRole('rowheader', { name: 'Phim thử' }).parentElement!
  expect(row).toHaveTextContent('80.000')
})

test('người dùng thường không xem được trang quản trị', async () => {
  account = { email: 'an@example.com', role: 'USER' }
  openPage('/admin')
  expect(await screen.findByText('Tài khoản này không xem được trang này')).toBeInTheDocument()
  expect(requests.map(({ path }) => path)).not.toContain('/api/admin/sessions')
})

test('phiên hết hạn giữa chừng thì phải đăng nhập lại, rồi về đúng trang đang xem', async () => {
  role = 'ADMIN'
  account = { email: 'admin@example.com', role }
  adminStatus = 401
  openPage('/admin')
  await screen.findByRole('heading', { name: 'Đăng nhập' })

  adminStatus = 200
  fillIn('admin@example.com', PASSWORD, 'Đăng nhập')
  expect(await screen.findByRole('heading', { name: 'Quản trị' })).toBeInTheDocument()
})

test('đăng nhập giữa lúc xem một sự kiện thì quay lại sự kiện đó', async () => {
  const router = openPage('/events/7')
  await clickLink('Đăng nhập')
  await clickLink('Tạo tài khoản')
  // Bấm lại link ở góc trên cũng không quên chỗ cũ.
  fireEvent.click(screen.getAllByRole('link', { name: 'Đăng nhập' })[0]!)
  await screen.findByRole('heading', { name: 'Đăng nhập' })
  fillIn('an@example.com', PASSWORD, 'Đăng nhập')
  expect(await screen.findByText('Mô tả phim')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/events/7')
})
