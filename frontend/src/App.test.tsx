import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { ParsedWishes, SeatAdvice, SeatWishes } from './advisor/advisor'
import type { Account } from './account/account'
import type { EventDetail, SessionDetail } from './event/events'
import type { Availability } from './event/holds'
import type { AdminQueue, Turn } from './event/queue'
import { openPage } from './openPage'
import type { Order, OrderWithTickets } from './order/orders'
import { cinemaLayout } from './venue/testLayout'
import type { VenueLayout } from './venue/venueLayout'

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
      opensAt: null,
    },
    {
      id: 2,
      // 1 giờ sáng ngày 27 ở Việt Nam, dù theo UTC vẫn là ngày 26.
      startsAt: '2026-12-26T18:00:00Z',
      venueName: 'Phòng thử',
      minPrice: 50_000,
      maxPrice: 80_000,
      availableSeats: 150,
      opensAt: null,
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
  opensAt: null,
  cancelReason: null,
  revision: 0,
}
const LAYOUT = cinemaLayout(3)
const PRICES = LAYOUT.seats.map(({ id, row }) => ({
  seatId: id,
  price: row === 'C' ? 80_000 : 50_000,
}))
const ALL_FREE: Availability = {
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

const BEST_OPTION: SeatAdvice['options'][number] = {
  reasons: ['BEST_VIEW'],
  seatIds: [5, 6],
  total: 160_000,
  together: true,
  averageScore: 95,
  lowestScore: 94,
}
const CHEAP_OPTION: SeatAdvice['options'][number] = {
  ...BEST_OPTION,
  reasons: ['BEST_VALUE', 'CHEAPEST'],
  seatIds: [3, 4],
  total: 100_000,
}

const MUST_QUEUE = () => Response.json({ mustQueue: true }, { status: 403 })
const QUEUE: AdminQueue = {
  sessionId: 1,
  title: EVENT.title,
  venueName: 'Phòng thử',
  startsAt: SESSION.startsAt,
  opensAt: null,
  maxInside: null,
  inside: 0,
  waiting: 0,
}

const PASSWORD = 'mat-khau-dung'

/** Backend giả, nhớ ai đang đăng nhập. */
let account: Account | null
let role: Account['role']
let event: EventDetail
let session: SessionDetail
let layout: VenueLayout
let availability: Availability | null
let adminStatus: number
let orders: OrderWithTickets[] | null
/** Vì sao mã giảm giá không dùng được, `null` là dùng được và giảm 20.000 đồng. */
let discountProblem: string | null
/** Các lần trả tiền tiếp theo không nhận được câu trả lời. */
let isPaymentCutOff: boolean
/** AI hiểu câu nói ra sao. Số là mã lỗi, `null` là AI đang tắt. */
let parsed: ParsedWishes | number | null
/** `null` là suất đã ngừng bán. */
let advice: SeatAdvice | null
/** Backend chờ tới lúc này mới trả lời lần tìm ghế. */
let searchGate: Promise<void>
/** Hàng chờ của suất: `null` là không có, không thì là câu trả lời cho lần hỏi tới. */
let turn: Turn | null
let queues: AdminQueue[]
let requests: { path: string; init: RequestInit | undefined }[]

const posts = () => requests.filter(({ init }) => init?.method === 'POST').map(({ path }) => path)

beforeEach(() => {
  account = null
  role = 'USER'
  event = EVENT
  session = SESSION
  layout = LAYOUT
  availability = ALL_FREE
  adminStatus = 200
  orders = []
  discountProblem = null
  isPaymentCutOff = false
  parsed = null
  advice = { options: [BEST_OPTION, CHEAP_OPTION], problem: null }
  searchGate = Promise.resolve()
  turn = null
  queues = [QUEUE]
  requests = []
  document.cookie = 'XSRF-TOKEN=ma-csrf'
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string, init?: RequestInit) => {
      requests.push({ path, init })
      if (init?.method) {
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
            {
              ...info,
              sessions: event.sessions.map(({ startsAt, minPrice, opensAt }) => ({
                startsAt,
                minPrice,
                opensAt,
              })),
            },
          ])
        case '/api/events/7':
          return Response.json(event)
        case '/api/sessions/1':
          return Response.json(session)
        case '/api/sessions/1/layout':
          return Response.json(layout)
        case '/api/sessions/1/availability':
          // null là backend hỏng.
          if (!availability) return new Response(null, { status: 502 })
          if (turn && !turn.inside) return MUST_QUEUE()
          return Response.json(availability)
        case '/api/sessions/1/queue':
          if (!account) return new Response(null, { status: 401 })
          return Response.json(turn)
        case '/api/admin/queues':
          return Response.json(queues)
        case '/api/admin/sessions/1/queue':
          queues = [{ ...queues[0]!, ...(JSON.parse(init!.body as string) as object) }]
          return new Response(null, { status: 204 })
        case '/api/sessions/1/prices':
          return Response.json(PRICES)
        case '/api/sessions/1/holds': {
          if (!account) return new Response(null, { status: 401 })
          if (!availability) return new Response(null, { status: 502 })
          if (turn && !turn.inside) return MUST_QUEUE()
          if (init?.method === 'DELETE') {
            availability = { ...availability, myHold: null }
            return Response.json(availability)
          }
          const { seatIds } = JSON.parse(init!.body as string) as { seatIds: number[] }
          const { held } = availability
          const taken = seatIds.filter((id) => held.includes(id))
          if (taken.length) return Response.json({ seatIds: taken }, { status: 409 })
          const total = seatIds.length * 50_000
          availability = { ...availability, myHold: { seatIds, total, msLeft: 600_000 } }
          return Response.json(availability)
        }
        case '/api/advisor':
          return Response.json({ understandsText: parsed !== null })
        case '/api/advisor/parse':
          return typeof parsed === 'number'
            ? new Response(null, { status: parsed })
            : Response.json(parsed)
        case '/api/sessions/1/recommendations':
          await searchGate
          return advice ? Response.json(advice) : new Response(null, { status: 410 })
        case '/api/sessions/1/discount': {
          if (discountProblem) return Response.json({ discountProblem }, { status: 422 })
          const { code } = JSON.parse(init!.body as string) as { code: string }
          const total = availability!.myHold!.total - 20_000
          return Response.json({ code: code.trim().toUpperCase(), discount: 20_000, total })
        }
        case '/api/orders/me':
          if (!orders) return new Response(null, { status: 502 })
          return Response.json(orders.map(({ order }) => order))
        case '/api/orders':
          if (isPaymentCutOff) throw new TypeError('mất mạng')
          return payFor(JSON.parse(init!.body as string) as PaymentBody)
        case '/api/orders/1':
        case '/api/orders/2': {
          const found = orders?.find(({ order }) => path.endsWith(`/${order.id}`))
          return found ? Response.json(found) : new Response(null, { status: 404 })
        }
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
        case '/api/admin/venues':
          return Response.json([{ code: 'san', name: 'Sân thử', seatCount: 1200 }])
        default:
          return new Response(null, { status: 404 })
      }
    }),
  )
})

type PaymentBody = {
  seatIds: number[]
  total: number
  discountCode?: string | null
  idempotencyKey: string
  simulatedPayment: 'SUCCESS' | 'DECLINED' | 'TIMED_OUT'
}

function payFor(body: PaymentBody): Response {
  const { seatIds, total, discountCode, simulatedPayment } = body
  const hold = availability!.myHold
  if (hold?.seatIds.join() !== seatIds.join()) return Response.json({}, { status: 409 })
  if (discountCode && discountProblem) {
    return Response.json({ discountProblem }, { status: 422 })
  }
  const status: Order['status'] = (
    { SUCCESS: 'PAID', DECLINED: 'FAILED', TIMED_OUT: 'EXPIRED' } as const
  )[simulatedPayment]
  const seats = LAYOUT.seats.filter(({ id }) => seatIds.includes(id))
  if (status !== 'FAILED') {
    const sold = status === 'PAID' ? seatIds : []
    availability = { ...availability!, sold, myHold: null }
  }
  const bought: OrderWithTickets = {
    order: {
      ...SESSION,
      id: orders!.length + 1,
      email: 'an@example.com',
      status,
      originalTotal: hold.total,
      discount: hold.total - total,
      discountCode: discountCode ?? null,
      total,
      refunded: 0,
      createdAt: SESSION.startsAt,
      seats,
    },
    tickets:
      status === 'PAID'
        ? seats.map((seat) => ({
            id: seat.id,
            seat,
            price: 50_000,
            discount: (hold.total - total) / seats.length,
            qrToken: `ma-${seat.id}`,
            usedAt: null,
          }))
        : [],
    cancelledTickets: [],
    cancelBy: SESSION.startsAt,
    canCancel: true,
  }
  orders!.unshift(bought)
  return Response.json(bought)
}

const payments = () =>
  requests
    .filter(({ path }) => path === '/api/orders')
    .map(({ init }) => JSON.parse(init!.body as string) as PaymentBody)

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
  // Chỉ suất sắp hết mới ghi còn mấy ghế.
  expect(screen.getAllByText(/^còn/).map((it) => it.textContent)).toEqual(['còn 6 ghế'])
  await clickLink(/14:00/)

  expect(await screen.findByRole('heading', { name: 'Phim thử' })).toBeInTheDocument()
  expect(screen.getByText(/14:00, Thứ Bảy, 26\/12\/2026, Phòng thử/)).toBeInTheDocument()
  expect(screen.getByText(/Giá vé: 50\.000\s₫ đến 80\.000\s₫/)).toBeInTheDocument()

  fireEvent.click(screen.getByRole('gridcell', { name: /^Hàng A, ghế 1, 89 điểm, 50\.000/ }))
  fireEvent.click(screen.getByRole('gridcell', { name: /^Hàng C, ghế 2, 89 điểm, 80\.000/ }))
  expect(screen.getByText(/Đang chọn 2 ghế: 130\.000\s₫/)).toBeInTheDocument()
  expect(screen.getByText(/^Giá vé: 80\.000\s₫$/)).toBeInTheDocument()
})

const seat = (name: string) => screen.getByRole('gridcell', { name: new RegExp(`^${name},`) })
const pick = (name: string) => fireEvent.click(seat(name))
const button = (name: string) => screen.getByRole('button', { name })

test('chưa mở bán thì trang chủ và trang sự kiện ghi giờ mở bán, một lần nếu suất nào cũng vậy', async () => {
  const [first, second] = sessions
  const opening = '2026-12-25T03:00:00Z'
  event = { ...EVENT, sessions: [{ ...first!, opensAt: opening }, second!] }
  openPage('/')
  await screen.findByRole('link', { name: 'Phim thử' })
  // Còn suất đang bán thì mua được rồi.
  expect(screen.queryByText(/^Mở bán/)).not.toBeInTheDocument()
  await clickLink('Phim thử')
  await screen.findByText('Mô tả phim')
  expect(screen.getByRole('link', { name: /^14:00/ })).toHaveTextContent('Mở bán 10:00, Thứ Sáu')
  expect(screen.getByRole('link', { name: /^01:00/ })).not.toHaveTextContent('Mở bán')

  cleanup()
  event = { ...EVENT, sessions: sessions.map((it) => ({ ...it, opensAt: opening })) }
  openPage('/')
  expect(await screen.findByText(/^Mở bán 10:00, Thứ Sáu/)).toBeVisible()
  await clickLink('Phim thử')
  expect(await screen.findByText(/^Mở bán lúc 10:00, Thứ Sáu/)).toBeVisible()
  expect(screen.getAllByText(/^Mở bán/)).toHaveLength(1)
})

test('suất đã bắt đầu thì nói rõ là ngừng bán và không cho chọn ghế', async () => {
  session = { ...SESSION, onSale: false }
  availability = { ...ALL_FREE, onSale: false }
  openPage('/sessions/1')
  expect(await screen.findByText('Suất này đã ngừng bán.')).toBeInTheDocument()
  pick('Hàng A, ghế 1')
  expect(seat('Hàng A, ghế 1')).toHaveAttribute('aria-selected', 'false')
  expect(seat('Hàng A, ghế 1')).toHaveAttribute('aria-disabled', 'true')
  expect(screen.getAllByText(/không chọn ghế được/)[0]).toBeVisible()
})

test('ghế đã bán hay đang có người giữ thì có tên gọi riêng và không chọn được', async () => {
  availability = { ...ALL_FREE, held: [1], sold: [2] }
  openPage('/sessions/1')
  await screen.findByRole('grid')

  expect(seat('Hàng A, ghế 1')).toHaveAccessibleName(/đang có người giữ$/)
  expect(seat('Hàng A, ghế 2')).toHaveAccessibleName(/đã bán$/)
  for (const name of ['Hàng A, ghế 1', 'Hàng A, ghế 2']) {
    expect(seat(name)).toHaveAttribute('aria-disabled', 'true')
    pick(name)
    expect(seat(name)).toHaveAttribute('aria-selected', 'false')
  }
  expect(button('Đăng nhập để giữ ghế')).toHaveAttribute('aria-disabled', 'true')
  // Nút mờ vẫn bấm được, và nói vì sao chưa đi tiếp.
  fireEvent.click(button('Đăng nhập để giữ ghế'))
  expect(screen.getByRole('status')).toHaveTextContent('Hãy chọn ghế trước')
})

test('khách chọn ghế, đăng nhập, quay lại vẫn còn ghế đang chọn rồi giữ và bỏ giữ', async () => {
  const router = openPage('/sessions/1')
  await screen.findByRole('grid')
  pick('Hàng A, ghế 1')
  pick('Hàng B, ghế 2')
  fireEvent.click(button('Đăng nhập để giữ ghế'))
  await screen.findByRole('heading', { name: 'Đăng nhập' })
  fillIn('an@example.com', PASSWORD, 'Đăng nhập')

  await screen.findByRole('grid')
  expect(router.state.location.pathname).toBe('/sessions/1')
  expect(seat('Hàng A, ghế 1')).toHaveAttribute('aria-selected', 'true')
  fireEvent.click(button('Giữ ghế'))

  expect(await screen.findByText(/Đang giữ 2 ghế: 100\.000/)).toBeInTheDocument()
  expect(screen.getByRole('timer')).toHaveTextContent('10:00')
  expect(button('Thanh toán')).toHaveAttribute('aria-disabled', 'false')
  expect(requests.at(-1)!.init!.body).toBe('{"seatIds":[1,4]}')

  // Chọn thêm ghế thì nhóm đang giữ vẫn còn, tới khi bấm đổi.
  pick('Hàng C, ghế 1')
  expect(screen.getByText(/^Giữ thêm.*: A1, B2$/)).toBeInTheDocument()
  fireEvent.click(button('Đổi sang ghế này'))
  expect(await screen.findByText(/Đang giữ 3 ghế/)).toBeInTheDocument()

  fireEvent.click(button('Bỏ giữ'))
  expect(await screen.findByText(/Đang chọn 3 ghế/)).toBeInTheDocument()
  expect(screen.queryByRole('timer')).not.toBeInTheDocument()
})

test('đang giữ ghế mà ra trang khác thì được nhắc còn bao lâu, và có đường quay lại', async () => {
  account = { email: 'an@example.com', role: 'USER' }
  const router = openPage('/sessions/1')
  await screen.findByRole('grid')
  pick('Hàng A, ghế 1')
  fireEvent.click(button('Giữ ghế'))
  await screen.findByText(/Đang giữ 1 ghế/)

  await act(() => router.navigate('/'))
  const reminder = within(await screen.findByRole('complementary', { name: 'Ghế đang giữ' }))
  expect(reminder.getByText(/^Đang giữ 1 ghế của Phim thử/)).toBeInTheDocument()
  expect(reminder.getByRole('timer')).toHaveTextContent('10:00')

  // Bỏ giữ ở tab khác thì lời nhắc tự mất.
  availability = ALL_FREE
  fireEvent(document, new Event('visibilitychange'))
  await waitFor(() => expect(screen.queryByRole('complementary')).not.toBeInTheDocument())
})

test('người khác đăng nhập thì không thấy lời nhắc, người đang giữ quay lại thì vẫn được nhắc', async () => {
  const an: Account = { email: 'an@example.com', role: 'USER' }
  const held: Availability = {
    ...ALL_FREE,
    myHold: { seatIds: [1], total: 50_000, msLeft: 60_000 },
  }
  account = an
  availability = held
  openPage('/sessions/1')
  await screen.findByText(/Đang giữ 1 ghế/)
  cleanup()

  // Bình mở cả trang chủ lẫn đúng suất đó.
  account = { email: 'binh@example.com', role: 'USER' }
  availability = { ...ALL_FREE, held: [1] }
  const asked = () => requests.filter(({ path }) => path.endsWith('/availability')).length
  const before = asked()
  openPage('/')
  await waitFor(() => expect(asked()).toBe(before + 1))
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  cleanup()
  openPage('/sessions/1')
  await screen.findByRole('grid')
  cleanup()

  account = an
  availability = held
  openPage('/')
  expect(await screen.findByRole('complementary', { name: 'Ghế đang giữ' })).toBeInTheDocument()
})

test('đăng nhập hay xem trang trả tiền rồi quay lại thì bấm lùi một cái là về trang sự kiện', async () => {
  const router = openPage('/events/7')
  await clickLink(/^14:00/)
  await screen.findByRole('grid')
  pick('Hàng A, ghế 1')
  fireEvent.click(button('Đăng nhập để giữ ghế'))
  await clickLink('Tạo tài khoản')
  await screen.findByRole('heading', { name: 'Tạo tài khoản' })
  fillIn('an@example.com', PASSWORD, 'Tạo tài khoản')

  await screen.findByRole('grid')
  fireEvent.click(button('Giữ ghế'))
  fireEvent.click(await screen.findByRole('button', { name: 'Thanh toán' }))
  await clickLink('Quay lại chọn ghế')
  await screen.findByRole('grid')

  await router.navigate(-1)
  expect(await screen.findByText('Mô tả phim')).toBeInTheDocument()
})

test('đăng xuất thì người đăng nhập sau không thấy ghế của người trước', async () => {
  account = { email: 'an@example.com', role: 'USER' }
  const router = openPage('/sessions/1')
  await screen.findByRole('grid')
  pick('Hàng A, ghế 1')
  await clickLink('Tài khoản')
  fireEvent.click(await screen.findByRole('button', { name: 'Đăng xuất' }))
  await screen.findByRole('heading', { name: 'Đăng nhập' })

  // Ghế An chọn giờ có người giữ.
  availability = { ...ALL_FREE, held: [1] }
  fillIn('binh@example.com', PASSWORD, 'Đăng nhập')
  await screen.findByText('binh@example.com')
  await router.navigate('/sessions/1')
  await screen.findByRole('grid')
  expect(screen.queryByText(/người khác lấy/)).not.toBeInTheDocument()
})

test('có người lấy trước thì nói rõ ghế nào, và không giữ ghế nào', async () => {
  account = { email: 'an@example.com', role: 'USER' }
  openPage('/sessions/1')
  await screen.findByRole('grid')
  pick('Hàng A, ghế 1')
  pick('Hàng A, ghế 2')
  availability = { ...ALL_FREE, held: [2] }
  fireEvent.click(button('Giữ ghế'))

  expect(await screen.findByText(/^Ghế A2 vừa có người khác lấy nên chưa giữ/)).toBeVisible()
  expect(seat('Hàng A, ghế 1')).toHaveAttribute('aria-selected', 'true')
  expect(seat('Hàng A, ghế 2')).toHaveAttribute('aria-selected', 'false')
  expect(
    await screen.findByRole('gridcell', { name: /^Hàng A, ghế 2.*có người giữ$/ }),
  ).toBeVisible()

  fireEvent.click(button('Đóng'))
  expect(screen.queryByText(/vừa có người khác lấy/)).not.toBeInTheDocument()
})

test('đang so sánh mà ghế bị lấy thì bàn phím không nhảy tới nút giữ ghế', async () => {
  openPage('/sessions/1')
  await screen.findByRole('grid')
  for (const name of ['Hàng A, ghế 1', 'Hàng B, ghế 2', 'Hàng C, ghế 1']) pick(name)
  fireEvent.click(button('So sánh góc nhìn'))
  screen.getByRole('combobox', { name: 'Ghế bên trái' }).focus()

  // Mất ghế thứ ba: vẫn so sánh, nhưng hết cái để đổi nên ô chọn biến mất.
  availability = { ...ALL_FREE, held: [1] }
  fireEvent(document, new Event('visibilitychange'))
  await vi.waitFor(() => expect(screen.queryByRole('combobox')).not.toBeInTheDocument())
  expect(screen.getByRole('group', { name: 'Bảng so sánh' })).toHaveFocus()

  // Mất luôn cả hai ghế đang so.
  availability = { ...ALL_FREE, held: [1, 4, 5] }
  fireEvent(document, new Event('visibilitychange'))
  await vi.waitFor(() => expect(screen.queryByRole('table')).not.toBeInTheDocument())
  expect(document.activeElement).toHaveAttribute('role', 'gridcell')
})

test('đang so sánh mà suất ngừng bán thì bấm giữ ghế vẫn thấy lý do', async () => {
  openPage('/sessions/1')
  await screen.findByRole('grid')
  pick('Hàng A, ghế 1')
  pick('Hàng B, ghế 2')
  fireEvent.click(button('So sánh góc nhìn'))
  availability = { ...ALL_FREE, onSale: false }
  fireEvent(document, new Event('visibilitychange'))
  await screen.findByText('Suất này đã ngừng bán.')

  fireEvent.click(button('Đăng nhập để giữ ghế'))
  expect(screen.getByRole('status')).toHaveTextContent('ngừng bán nên không giữ ghế được')
  fireEvent.click(button('Về sơ đồ (Esc)'))
  expect(screen.getByRole('status')).not.toHaveTextContent('ngừng bán nên không giữ ghế được')
})

test('hết phiên lúc bấm giữ thì đăng nhập lại rồi về đúng chỗ, ghế vẫn còn', async () => {
  account = { email: 'an@example.com', role: 'USER' }
  openPage('/sessions/1')
  await screen.findByRole('grid')
  pick('Hàng A, ghế 1')
  account = null
  fireEvent.click(button('Giữ ghế'))
  await screen.findByRole('heading', { name: 'Đăng nhập' })
  fillIn('an@example.com', PASSWORD, 'Đăng nhập')
  await screen.findByRole('grid')
  expect(seat('Hàng A, ghế 1')).toHaveAttribute('aria-selected', 'true')
})

test('mất mạng lúc giữ mà backend đã giữ xong thì không còn dòng báo lỗi', async () => {
  account = { email: 'an@example.com', role: 'USER' }
  openPage('/sessions/1')
  await screen.findByRole('grid')
  pick('Hàng A, ghế 1')
  const normalFetch = vi.mocked(fetch).getMockImplementation()!
  let answerNext = () => {}
  vi.mocked(fetch)
    .mockImplementationOnce(async (...args) => {
      await normalFetch(...args)
      throw new TypeError('mất mạng')
    })
    .mockImplementationOnce(async (...args) => {
      await new Promise<void>((resolve) => (answerNext = resolve))
      return normalFetch(...args)
    })
  fireEvent.click(button('Giữ ghế'))
  expect(await screen.findByText(/^Không gọi được máy chủ/)).toBeInTheDocument()
  answerNext()

  expect(await screen.findByText(/Đang giữ 1 ghế/)).toBeInTheDocument()
  expect(screen.queryByText(/^Không gọi được máy chủ/)).not.toBeInTheDocument()
  expect(button('Thanh toán')).toHaveAttribute('aria-disabled', 'false')
})

describe('trả tiền', () => {
  beforeEach(() => {
    account = { email: 'an@example.com', role: 'USER' }
    availability = { ...ALL_FREE, myHold: { seatIds: [1, 2], total: 100_000, msLeft: 600_000 } }
  })
  const payButton = () => screen.findByRole('button', { name: 'Thanh toán mô phỏng' })

  test('từ ghế đang giữ tới vé có mã QR, rồi xem lại vé ở trang tài khoản', async () => {
    const router = openPage('/sessions/1')
    fireEvent.click(await screen.findByRole('button', { name: 'Thanh toán' }))
    expect(await screen.findByText('Đây là thanh toán mô phỏng.')).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /^Ghế A1 50\.000/ })).toBeInTheDocument()
    expect(screen.getByText(/^Tổng cộng/)).toHaveTextContent(/100\.000/)
    expect(screen.getByRole('timer')).toHaveTextContent('10:00')
    fireEvent.click(await payButton())

    expect(await screen.findByTitle('Mã QR của vé ghế A1')).toBeInTheDocument()
    expect(screen.getByTitle('Mã QR của vé ghế A2')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/orders/1')
    expect(screen.getByRole('heading', { name: 'Đã có vé' })).toHaveFocus()
    expect(payments()).toMatchObject([
      { sessionId: 1, seatIds: [1, 2], total: 100_000, simulatedPayment: 'SUCCESS' },
    ])

    await clickLink('Tất cả vé của tôi')
    await clickLink(/^Phim thử.*Ghế A1, A2/)
    expect(await screen.findByTitle('Mã QR của vé ghế A1')).toBeInTheDocument()

    // Quay lại trang chọn ghế thì không báo nhầm là ghế vừa mua bị người khác lấy.
    await router.navigate('/sessions/1')
    await screen.findByRole('grid')
    expect(screen.queryByText(/người khác lấy/)).not.toBeInTheDocument()
  })

  const enterCode = async (code: string) => {
    fireEvent.change(await screen.findByLabelText('Mã giảm giá'), { target: { value: code } })
  }

  test('dùng mã giảm giá thì trả đúng số tiền sau khi giảm, vé và đơn ghi rõ', async () => {
    openPage('/sessions/1/checkout')
    await enterCode(' bot20k ')
    fireEvent.click(button('Áp dụng'))
    expect(await screen.findByRole('row', { name: /^Giảm giá −20\.000/ })).toBeInTheDocument()
    expect(screen.getByLabelText('Mã giảm giá')).toHaveValue('BOT20K')
    expect(screen.getByText(/^Tổng cộng/)).toHaveTextContent(/80\.000/)

    fireEvent.click(await payButton())
    expect(await screen.findByText(/^Đơn số 1/)).toHaveTextContent(
      /tổng cộng 80\.000\s₫, đã giảm 20\.000\s₫ nhờ mã BOT20K/,
    )
    expect(screen.getByText(/^Vé số 1/)).toHaveTextContent(/40\.000/)
    expect(payments()).toMatchObject([{ total: 80_000, discountCode: 'BOT20K' }])
  })

  test('bỏ mã thì về giá cũ, chưa bấm áp dụng thì nhắc chứ không trả đủ tiền', async () => {
    openPage('/sessions/1/checkout')
    await enterCode('BOT20K')
    fireEvent.click(await payButton())
    expect(await screen.findByText(/^Mã giảm giá chưa được áp dụng/)).toBeInTheDocument()
    expect(payments()).toEqual([])

    fireEvent.click(button('Áp dụng'))
    await screen.findByRole('row', { name: /^Giảm giá/ })
    expect(screen.queryByText(/^Mã giảm giá chưa/)).not.toBeInTheDocument()
    fireEvent.click(button('Bỏ mã'))
    expect(screen.getByText(/^Tổng cộng/)).toHaveTextContent(/100\.000/)
    fireEvent.click(await payButton())
    await screen.findByTitle('Mã QR của vé ghế A1')
    expect(payments()).toMatchObject([{ total: 100_000, discountCode: null }])
  })

  test('mã hết lượt đúng lúc trả tiền thì nói rõ, tính lại tiền và còn giữ ghế', async () => {
    openPage('/sessions/1/checkout')
    await enterCode('BOT20K')
    fireEvent.click(button('Áp dụng'))
    await screen.findByRole('row', { name: /^Giảm giá/ })
    discountProblem = 'USED_UP'
    fireEvent.click(await payButton())

    expect(
      await screen.findByText(/^Mã này đã hết lượt\. Bạn chưa bị trừ tiền/),
    ).toBeInTheDocument()
    expect(screen.getByText(/^Tổng cộng/)).toHaveTextContent(/100\.000/)
    expect(screen.getByLabelText('Mã giảm giá')).toHaveValue('')
    fireEvent.click(await payButton())
    expect(await screen.findByTitle('Mã QR của vé ghế A1')).toBeInTheDocument()
    expect(payments().map(({ total }) => total)).toEqual([80_000, 100_000])
  })

  test.each([
    ['UNKNOWN', /^Không có mã này/],
    ['STOPPED', /ngừng dùng/],
    ['EXPIRED', /hết hạn/],
    ['USED_UP', /hết lượt/],
    ['ALREADY_USED', /^Bạn đã dùng mã này rồi/],
  ])('mã không dùng được vì %s thì nói vì sao', async (problem, reason) => {
    discountProblem = problem
    openPage('/sessions/1/checkout')
    await enterCode('BOT20K')
    fireEvent.click(button('Áp dụng'))
    expect(await screen.findByText(reason)).toBeInTheDocument()
    expect(screen.getByLabelText('Mã giảm giá')).toHaveValue('BOT20K')
    expect(screen.getByText(/^Tổng cộng/)).toHaveTextContent(/100\.000/)
  })

  test('nhập sai quá nhiều, mất mạng, hay mất ghế lúc thử mã', async () => {
    openPage('/sessions/1/checkout')
    await enterCode('BOT20K')
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json({}, { status: 429, headers: { 'Retry-After': '90' } }),
    )
    fireEvent.click(button('Áp dụng'))
    expect(await screen.findByText(/quá nhiều lần\. Hãy thử lại sau 2 phút/)).toBeInTheDocument()

    vi.mocked(fetch).mockRejectedValueOnce(new TypeError('mất mạng'))
    fireEvent.click(button('Áp dụng'))
    expect(await screen.findByText(/^Chưa kiểm tra được mã/)).toBeInTheDocument()

    vi.mocked(fetch).mockResolvedValueOnce(Response.json({}, { status: 409 }))
    fireEvent.click(button('Áp dụng'))
    expect(await screen.findByText('Các ghế này không còn được giữ cho bạn')).toBeInTheDocument()
  })

  test('bị từ chối thì thử lại bằng mã mới, chưa rõ kết quả thì gửi lại đúng mã cũ', async () => {
    openPage('/sessions/1/checkout')
    fireEvent.click(await screen.findByLabelText('Bị ngân hàng từ chối'))
    fireEvent.click(await payButton())
    expect(await screen.findByText(/^Thanh toán bị từ chối/)).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('Thanh toán thành công'))
    isPaymentCutOff = true
    fireEvent.click(await payButton())
    expect(await screen.findByText(/^Chưa biết kết quả/)).toBeInTheDocument()
    isPaymentCutOff = false
    fireEvent.click(await payButton())
    await screen.findByTitle('Mã QR của vé ghế A1')

    const [declined, lost, again] = payments().map(({ idempotencyKey }) => idempotencyKey)
    expect(declined).toMatch(/^[0-9a-f]{32}$/)
    expect(lost).not.toBe(declined)
    expect(again).toBe(lost)
  })

  test('chưa rõ kết quả mà hết giờ giữ thì vẫn hỏi lại được, và nhận đúng đơn đã mua', async () => {
    availability!.myHold!.msLeft = 1500
    openPage('/sessions/1/checkout')
    const pay = await payButton()
    let paid: Response
    vi.mocked(fetch).mockImplementationOnce((_, init) => {
      paid = payFor(JSON.parse(init!.body as string) as PaymentBody)
      return Promise.reject(new TypeError('mất mạng'))
    })
    fireEvent.click(pay)
    expect(await screen.findByText(/^Chưa biết kết quả/)).toBeInTheDocument()
    await vi.waitFor(() => expect(screen.getByRole('timer')).toHaveTextContent('0:00'), 3000)
    vi.mocked(fetch).mockImplementationOnce(async () => paid)
    fireEvent.click(await payButton())
    expect(await screen.findByTitle('Mã QR của vé ghế A1')).toBeInTheDocument()
  })

  test('quá thời gian thanh toán thì mất ghế, không có vé', async () => {
    openPage('/sessions/1/checkout')
    fireEvent.click(await screen.findByLabelText('Quá thời gian thanh toán'))
    fireEvent.click(await payButton())
    expect(
      await screen.findByRole('heading', { name: 'Đã quá thời gian thanh toán' }),
    ).toHaveFocus()
    await clickLink('Vé của tôi')
    await clickLink(/Quá hạn$/)
    expect(await screen.findByText(/^Quá thời gian thanh toán nên/)).toBeInTheDocument()
    expect(screen.queryByTitle(/Mã QR/)).not.toBeInTheDocument()
  })

  test('ghế không còn giữ thì không trả tiền được', async () => {
    const router = openPage('/sessions/1/checkout')
    const pay = await payButton()
    availability = ALL_FREE
    fireEvent.click(pay)
    expect(await screen.findByText('Các ghế này không còn được giữ cho bạn')).toBeInTheDocument()
    await clickLink('Chọn ghế')
    await screen.findByRole('grid')
    await router.navigate('/sessions/1/checkout')
    expect(await screen.findByText('Bạn không giữ ghế nào của suất này')).toBeInTheDocument()
  })

  test('hết phiên lúc trả tiền thì đăng nhập lại rồi về đúng trang trả tiền', async () => {
    openPage('/sessions/1/checkout')
    const pay = await payButton()
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 401 }))
    fireEvent.click(pay)
    await screen.findByRole('heading', { name: 'Đăng nhập' })
    fillIn('an@example.com', PASSWORD, 'Đăng nhập')
    expect(await payButton()).toBeInTheDocument()
  })

  test('đăng xuất ở tab khác rồi bấm Thanh toán thì đăng nhập lại, xong về trang trả tiền', async () => {
    const mine = availability!
    const router = openPage('/sessions/1')
    const goToPay = await screen.findByRole('button', { name: 'Thanh toán' })
    account = null
    availability = { ...ALL_FREE, held: [1, 2] }
    fireEvent.click(goToPay)
    await screen.findByRole('heading', { name: 'Đăng nhập' })
    expect(screen.queryByText(/không giữ ghế nào/)).not.toBeInTheDocument()

    availability = mine
    fillIn('an@example.com', PASSWORD, 'Đăng nhập')
    expect(await payButton()).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/sessions/1/checkout')
  })

  test('đăng xuất ở tab khác rồi quay lại trang trả tiền thì phải đăng nhập lại', async () => {
    openPage('/sessions/1/checkout')
    await payButton()
    account = null
    availability = { ...ALL_FREE, held: [1, 2] }
    fireEvent(document, new Event('visibilitychange'))
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument()
  })

  test('đăng xuất ở tab khác thì trang chọn ghế nói đúng lý do', async () => {
    openPage('/sessions/1')
    await screen.findByRole('button', { name: 'Thanh toán' })
    account = null
    availability = { ...ALL_FREE, held: [1, 2] }
    fireEvent(document, new Event('visibilitychange'))
    expect(await screen.findByText(/^Bạn đã đăng xuất\./)).toBeInTheDocument()
    expect(screen.queryByText(/người khác lấy/)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toBeInTheDocument()
  })

  describe('suất có hàng chờ, đăng xuất ở tab khác thì backend không cho xem ghế nữa', () => {
    const logOutElsewhere = () => {
      account = null
      turn = { inside: false, ahead: 0, opensInMs: null }
    }

    test('trang chọn ghế mời đăng nhập lại, không nói là hết lượt', async () => {
      openPage('/sessions/1')
      await screen.findByRole('button', { name: 'Thanh toán' })
      logOutElsewhere()
      fireEvent(document, new Event('visibilitychange'))
      expect(await screen.findByRole('link', { name: 'Đăng nhập để xếp hàng' })).toBeInTheDocument()
      expect(screen.queryByText('Lượt chọn ghế của bạn đã hết.')).not.toBeInTheDocument()
    })

    test('bấm Thanh toán thì đăng nhập lại, không nói là không giữ ghế nào', async () => {
      openPage('/sessions/1')
      const goToPay = await screen.findByRole('button', { name: 'Thanh toán' })
      logOutElsewhere()
      fireEvent.click(goToPay)
      expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument()

      turn = null
      fillIn('an@example.com', PASSWORD, 'Đăng nhập')
      expect(await payButton()).toBeInTheDocument()
    })

    test('đang ở trang trả tiền thì đăng nhập lại, không nói là mất ghế', async () => {
      openPage('/sessions/1/checkout')
      await payButton()
      logOutElsewhere()
      fireEvent(document, new Event('visibilitychange'))
      expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument()
    })
  })

  test('đổi ghế ở tab khác thì quay lại tab này là biết ngay', async () => {
    openPage('/sessions/1/checkout')
    await payButton()
    availability!.myHold!.msLeft = 59_000
    fireEvent(document, new Event('visibilitychange'))
    expect(await screen.findByText('Chỉ còn một phút giữ ghế.')).toBeInTheDocument()

    availability = { ...ALL_FREE, myHold: { seatIds: [3], total: 50_000, msLeft: 600_000 } }
    fireEvent(document, new Event('visibilitychange'))
    expect(await screen.findByText('Các ghế này không còn được giữ cho bạn')).toBeInTheDocument()
    expect(payments()).toEqual([])
  })

  test('rời trang trước khi có kết quả thì ở lại trang mới, không báo nhầm người khác lấy ghế', async () => {
    const router = openPage('/sessions/1')
    fireEvent.click(await screen.findByRole('button', { name: 'Thanh toán' }))
    const pay = await payButton()
    let arrive = () => {}
    vi.mocked(fetch).mockImplementationOnce((_, init) => {
      const bought = payFor(JSON.parse(init!.body as string) as PaymentBody)
      return new Promise((resolve) => (arrive = () => resolve(bought)))
    })
    fireEvent.click(pay)
    fireEvent.click(screen.getByRole('link', { name: 'Quay lại chọn ghế' }))
    await screen.findByRole('grid')
    await act(async () => arrive())

    expect(router.state.location.pathname).toBe('/sessions/1')
    expect(seat('Hàng A, ghế 1')).toHaveAccessibleName(/đã bán$/)
    expect(screen.queryByText(/người khác lấy/)).not.toBeInTheDocument()
  })

  test('hết giờ giữ ngay trên trang trả tiền', async () => {
    availability!.myHold!.msLeft = 300
    openPage('/sessions/1/checkout')
    await payButton()
    expect(await screen.findByRole('heading', { name: 'Đã hết giờ giữ ghế' })).toHaveFocus()
    expect(payments()).toEqual([])
  })

  test('không tải được vé thì vẫn đăng xuất được', async () => {
    orders = null
    openPage('/account')
    expect(await screen.findByText('Không tải được vé.')).toBeInTheDocument()
    orders = []
    fireEvent.click(button('Tải lại'))
    expect(await screen.findByText('Chưa có vé nào.')).toBeInTheDocument()
    fireEvent.click(button('Đăng xuất'))
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument()
  })
})

describe('khi thời gian trôi', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    account = { email: 'an@example.com', role: 'USER' }
  })
  afterEach(() => {
    vi.useRealTimers()
  })
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  const asked = () => requests.filter(({ path }) => path.endsWith('/availability')).length

  test('ghế đang chọn bị người khác lấy thì tự bỏ và báo', async () => {
    openPage('/sessions/1')
    await screen.findByRole('grid')
    pick('Hàng A, ghế 1')
    pick('Hàng A, ghế 2')
    availability = { ...ALL_FREE, sold: [1] }
    await wait(4500)
    expect(screen.getByText(/^Ghế A1 vừa có người khác lấy/)).toBeVisible()
    expect(seat('Hàng A, ghế 1')).toHaveAccessibleName(/đã bán$/)
    expect(seat('Hàng A, ghế 2')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText(/Đang chọn 1 ghế/)).toBeInTheDocument()
  })

  test('ban tổ chức đổi sơ đồ thì tải lại, báo, và giữ các ghế đang chọn còn đó', async () => {
    openPage('/sessions/1')
    await screen.findByRole('grid')
    pick('Hàng A, ghế 1')
    // Thêm hàng D.
    layout = { ...cinemaLayout(4), revision: 2 }
    availability = { ...ALL_FREE, layoutRevision: 2 }
    await wait(4500)
    expect(await screen.findByText(/^Ban tổ chức vừa đổi sơ đồ/)).toBeVisible()
    expect(screen.getAllByRole('gridcell')).toHaveLength(8)
    expect(seat('Hàng A, ghế 1')).toHaveAttribute('aria-selected', 'true')
    // Tải lại đúng một lần, không lặp mãi.
    const loads = () => requests.filter(({ path }) => path.endsWith('/layout')).length
    expect(loads()).toBe(2)
    await wait(9000)
    expect(loads()).toBe(2)
  })

  test('quản trị đổi giá của riêng suất này thì trang tự tải lại giá mới', async () => {
    openPage('/sessions/1')
    await screen.findByRole('grid')
    session = { ...SESSION, revision: 1 }
    availability = { ...ALL_FREE, sessionRevision: 1 }
    await wait(4500)
    expect(await screen.findByText(/^Ban tổ chức vừa đổi/)).toBeVisible()
    const loads = () => requests.filter(({ path }) => path.endsWith('/prices')).length
    expect(loads()).toBe(2)
    await wait(9000)
    expect(loads()).toBe(2)
  })

  describe('ban tổ chức huỷ suất', () => {
    const cancelSession = () => {
      session = { ...SESSION, onSale: false, cancelReason: 'Ca sĩ bị ốm', revision: 1 }
      availability = { ...ALL_FREE, onSale: false, isCancelled: true, sessionRevision: 1 }
    }
    const heading = () => screen.findByRole('heading', { name: 'Suất diễn đã bị huỷ' })
    const myHold = { seatIds: [1, 2], total: 100_000, msLeft: 600_000 }

    test('đang giữ ghế thì vài giây sau là biết, kèm lý do', async () => {
      availability = { ...ALL_FREE, myHold }
      openPage('/sessions/1')
      await screen.findByRole('button', { name: 'Bỏ giữ' })
      cancelSession()
      await wait(4500)
      expect(await heading()).toHaveFocus()
      expect(screen.getByText('Lý do: Ca sĩ bị ốm')).toBeVisible()
      expect(screen.queryByRole('grid')).not.toBeInTheDocument()
      const loads = requests.length
      await wait(20_000)
      expect(requests).toHaveLength(loads)

      // Đã được báo rồi thì trang khác không nhắc lại.
      await clickLink('Vé của tôi')
      await screen.findByText('Chưa có vé nào.')
      expect(screen.queryByText(/bạn vừa giữ ghế/)).not.toBeInTheDocument()
    })

    test('đang ở trang trả tiền thì cũng biết, không cần bấm gì', async () => {
      availability = { ...ALL_FREE, myHold }
      openPage('/sessions/1/checkout')
      await screen.findByRole('button', { name: 'Thanh toán mô phỏng' })
      cancelSession()
      await wait(10_500)
      expect(await heading()).toBeVisible()
      expect(payments()).toEqual([])
    })

    test('bấm trả tiền đúng lúc suất bị huỷ thì nói rõ, không có đơn nào', async () => {
      availability = { ...ALL_FREE, myHold }
      openPage('/sessions/1/checkout')
      const pay = await screen.findByRole('button', { name: 'Thanh toán mô phỏng' })
      cancelSession()
      vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 410 }))
      fireEvent.click(pay)
      expect(await heading()).toBeVisible()
      expect(orders).toEqual([])
    })

    test('đang xem trang khác thì dòng nhắc giữ ghế đổi thành báo huỷ', async () => {
      availability = { ...ALL_FREE, myHold }
      openPage('/sessions/1')
      await screen.findByRole('button', { name: 'Bỏ giữ' })
      await clickLink('Tài khoản')
      expect(await screen.findByText(/^Đang giữ 2 ghế của Phim thử/)).toBeVisible()
      cancelSession()
      await wait(15_500)
      expect(screen.getByText('Suất Phim thử bạn vừa giữ ghế đã bị huỷ')).toBeVisible()
      await clickLink('Xem lý do')
      expect(await heading()).toBeVisible()
    })

    test('đang xếp hàng thì tới lần hỏi sau là biết', async () => {
      turn = { inside: false, ahead: 12, opensInMs: null }
      openPage('/sessions/1')
      await screen.findByText('12')
      cancelSession()
      turn = { inside: true, ahead: 0, opensInMs: null }
      await wait(4500)
      expect(await heading()).toBeVisible()
    })
  })

  test('ghế vừa được gợi ý mà bị lấy mất thì nút đổi thành tìm lại', async () => {
    const dialog = await openAdvisor()
    fireEvent.click(dialog.getByRole('button', { name: 'Tìm ghế' }))
    const pick = await dialog.findByRole('button', { name: 'Xem chỗ này: Hàng B, ghế 1 và 2' })
    pick.focus()

    availability = { ...ALL_FREE, sold: [4] }
    await wait(4100)
    expect(dialog.getByText('Vừa có người khác lấy hàng B, ghế 1 và 2.')).toBeInTheDocument()
    expect(dialog.getByRole('button', { name: 'Tìm lại' })).toHaveFocus()
  })

  test('đếm ngược tới hết giờ thì hỏi lại ngay, báo, và vẫn giữ lựa chọn', async () => {
    const endsAt = performance.now() + 62_000
    const backend = {
      ...ALL_FREE,
      get myHold() {
        const msLeft = endsAt - performance.now()
        return msLeft > 0 ? { seatIds: [1], total: 50_000, msLeft } : null
      },
    }
    availability = backend
    openPage('/sessions/1')
    const timer = await screen.findByRole('timer')
    expect(seat('Hàng A, ghế 1')).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByText('Chỉ còn một phút giữ ghế.')).not.toBeInTheDocument()

    // Mất mạng thì đồng hồ vẫn chạy, và nói là tình trạng ghế có thể đã cũ.
    availability = null
    await wait(12_000)
    expect(timer).toHaveTextContent(/^0:(49|50)$/)
    expect(screen.getByText('Chỉ còn một phút giữ ghế.')).toBeInTheDocument()
    expect(screen.getByText(/Mất kết nối/)).toBeInTheDocument()

    availability = backend
    await wait(4100)
    expect(screen.queryByText(/Mất kết nối/)).not.toBeInTheDocument()
    await wait(endsAt - performance.now() - 600)
    expect(timer).toHaveTextContent('0:01')
    button('Bỏ giữ').focus()
    await wait(1500)
    // Nút vừa biến mất ngay dưới tay người dùng bàn phím.
    expect(button('Giữ ghế')).toHaveFocus()
    expect(screen.getByText(/^Đã hết giờ giữ ghế/)).toBeInTheDocument()
    expect(seat('Hàng A, ghế 1')).toHaveAttribute('aria-selected', 'true')
    expect(button('Giữ ghế')).toHaveAttribute('aria-disabled', 'false')
  })

  test('chưa mở bán thì đếm ngược, chọn sẵn ghế được, tới giờ là giữ được ngay', async () => {
    account = { email: 'an@example.com', role: 'USER' }
    const opensAt = performance.now() + 65_000
    const waiting = {
      ...ALL_FREE,
      get onSale() {
        return performance.now() >= opensAt
      },
      get opensInMs() {
        const msLeft = Math.ceil(opensAt - performance.now())
        return msLeft > 0 ? msLeft : null
      },
    }
    availability = waiting
    session = { ...SESSION, onSale: false, opensAt: '2026-12-25T03:00:00Z' }
    openPage('/sessions/1')
    const timer = await screen.findByRole('timer')
    expect(timer).toHaveTextContent('1:05')
    expect(screen.getByText(/^Mở bán lúc 10:00, Thứ Sáu/)).toBeVisible()
    expect(screen.queryByText(/ngừng bán/)).not.toBeInTheDocument()

    pick('Hàng A, ghế 1')
    expect(button('Giữ ghế')).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(button('Giữ ghế'))
    expect(screen.getAllByText(/^Chưa tới giờ mở bán/)[0]).toBeInTheDocument()
    expect(posts()).toEqual([])

    await wait(64_000)
    expect(button('Giữ ghế')).toHaveAttribute('aria-disabled', 'true')
    // Không phải chờ tới lần hỏi bốn giây một lần.
    await wait(1100)
    expect(screen.getByText('Đã mở bán, giữ ghế được rồi.')).toBeInTheDocument()
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    expect(screen.queryByText(/^Mở bán lúc/)).not.toBeInTheDocument()
    availability = { ...ALL_FREE }
    fireEvent.click(button('Giữ ghế'))
    expect(await screen.findByRole('button', { name: 'Thanh toán' })).toBeInTheDocument()
  })

  test('chưa mở bán mà có hàng chờ thì đếm ngược ở màn hàng chờ, tới giờ thì có số thứ tự', async () => {
    account = { email: 'an@example.com', role: 'USER' }
    session = { ...SESSION, onSale: false, opensAt: '2026-12-25T03:00:00Z' }
    turn = { inside: false, ahead: 0, opensInMs: 90_000 }
    openPage('/sessions/1')
    expect(await screen.findByRole('timer')).toHaveTextContent('1:30')
    expect(screen.getByText(/bốc thăm/)).toBeInTheDocument()
    expect(screen.queryByText('Bạn là người kế tiếp')).not.toBeInTheDocument()
    expect(document.title).toMatch(/^Sắp mở bán/)
    // Chưa tới giờ thì thỉnh thoảng mới hỏi, để cả đám đông chờ sẵn không làm nặng máy chủ.
    await wait(29_000)
    expect(posts()).toHaveLength(1)

    // Mỗi lần hỏi lệch ngẫu nhiên tới 1 giây, nên chừa dư.
    turn = { inside: false, ahead: 0, opensInMs: 5000 }
    await wait(2500)
    expect(posts()).toHaveLength(2)
    turn = { inside: false, ahead: 41, opensInMs: null }
    await wait(6000)
    expect(screen.getByText('41')).toBeInTheDocument()
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
  })

  test('chưa đăng nhập thì đăng nhập trước giờ mở bán được', async () => {
    account = null
    availability = { ...ALL_FREE, onSale: false, opensInMs: 90_000 }
    openPage('/sessions/1')
    await screen.findByRole('grid')
    pick('Hàng A, ghế 1')
    fireEvent.click(button('Đăng nhập để giữ ghế'))
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument()
  })

  test('suất có hàng chờ thì xếp hàng, tới lượt là tự vào, hết lượt thì phải bấm mới xếp lại', async () => {
    turn = { inside: false, ahead: 12, opensInMs: null }
    openPage('/sessions/1')
    expect(await screen.findByText('12')).toBeInTheDocument()
    expect(document.title).toMatch(/^Còn 12 người/)
    expect(screen.queryByRole('grid')).not.toBeInTheDocument()

    turn = { inside: false, ahead: 0, opensInMs: null }
    await wait(4100)
    expect(screen.getByText('Bạn là người kế tiếp')).toBeInTheDocument()

    turn = { inside: true, ahead: 0, opensInMs: null }
    availability = { ...ALL_FREE, visitMsLeft: 10_000 }
    await wait(4100)
    await screen.findByRole('grid')
    pick('Hàng A, ghế 1')
    expect(screen.getByRole('timer')).toHaveTextContent(/^0:(10|0\d)$/)

    turn = { inside: false, ahead: 3, opensInMs: null }
    await wait(10_500)
    expect(screen.getByText('Lượt chọn ghế của bạn đã hết.')).toBeInTheDocument()
    const before = posts().length
    await wait(20_000)
    expect(posts()).toHaveLength(before)

    fireEvent.click(screen.getByRole('button', { name: 'Xếp hàng lại' }))
    expect(await screen.findByText('3')).toBeInTheDocument()
  })

  test('hết lượt mà còn giữ ghế, rồi bỏ giữ, thì cũng phải bấm mới xếp lại', async () => {
    account = { email: 'an@example.com', role: 'USER' }
    const myHold = { seatIds: [1], total: 50_000, msLeft: 600_000 }
    availability = { ...ALL_FREE, myHold, visitMsLeft: 5000 }
    openPage('/sessions/1')
    await screen.findByRole('button', { name: 'Bỏ giữ' })
    availability = { ...ALL_FREE, myHold }
    await wait(5100)

    fireEvent.click(button('Bỏ giữ'))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Bỏ giữ' })).toBeNull())
    turn = { inside: false, ahead: 3, opensInMs: null }
    await wait(4100)
    expect(screen.getByText('Lượt chọn ghế của bạn đã hết.')).toBeInTheDocument()
    expect(posts()).toEqual([])
  })

  test('đang xem mà hàng chờ được bật thì vào hàng luôn, không báo nhầm là hết lượt', async () => {
    openPage('/sessions/1')
    await screen.findByRole('grid')
    turn = { inside: false, ahead: 5, opensInMs: null }
    await wait(4100)
    expect(await screen.findByText('5')).toBeInTheDocument()
    expect(screen.queryByText('Lượt chọn ghế của bạn đã hết.')).not.toBeInTheDocument()
  })

  test('đang xếp hàng mà mất mạng thì vẫn hỏi tiếp, tab ẩn cũng hỏi, tới lượt thì đổi tên thẻ', async () => {
    turn = { inside: false, ahead: 2, opensInMs: null }
    openPage('/sessions/1')
    await screen.findByText('2')
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError()).mockRejectedValueOnce(new TypeError())
    await wait(8200)
    expect(screen.getByRole('alert')).toHaveTextContent('Mất kết nối')

    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    turn = { inside: true, ahead: 0, opensInMs: null }
    await wait(4100)
    await screen.findByRole('grid')
    expect(document.title).toMatch(/^Tới lượt bạn!/)
    hidden.mockRestore()
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(document.title).toMatch(/^Phim thử/)
  })

  test('tab đang ẩn thì không hỏi, mở ra lại thì hỏi ngay', async () => {
    openPage('/sessions/1')
    await screen.findByRole('grid')
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    await wait(20_000)
    expect(asked()).toBe(1)
    hidden.mockReturnValue(false)
    fireEvent(document, new Event('visibilitychange'))
    await wait(10)
    expect(asked()).toBe(2)
    hidden.mockRestore()
  })
})

test('sự kiện, suất hay địa chỉ không có thật thì có đường quay về', async () => {
  const router = openPage('/events/99')
  expect(await screen.findByText('Không tìm thấy sự kiện')).toBeInTheDocument()
  await router.navigate('/sessions/99')
  expect(await screen.findByText('Không tìm thấy suất diễn')).toBeInTheDocument()
  await router.navigate('/khong-co')
  expect(await screen.findByText('Không có trang này')).toBeInTheDocument()
  await clickLink('Về trang sự kiện')
  expect(await screen.findByRole('heading', { name: 'Sự kiện sắp diễn' })).toBeInTheDocument()
})

test('đăng ký thì vào luôn tài khoản mới, đăng xuất thì về trang đăng nhập', async () => {
  const router = openPage('/')
  await clickLink('Đăng nhập')
  await clickLink('Tạo tài khoản')
  fillIn('an@example.com', PASSWORD, 'Tạo tài khoản')
  await screen.findByRole('heading', { name: 'Sự kiện sắp diễn' })

  await clickLink('Tài khoản')
  expect(await screen.findByText('an@example.com')).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Trang quản trị' })).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }))
  expect(await screen.findByRole('link', { name: 'Đăng nhập' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/login')
  expect(posts()).toEqual(['/api/auth/register', '/api/auth/login', '/api/auth/logout'])
})

test('gõ thiếu thì báo bằng tiếng Việt, đổi sang tạo tài khoản thì không phải gõ lại email', async () => {
  openPage('/login')
  await screen.findByRole('heading', { name: 'Đăng nhập' })
  fillIn('an', PASSWORD, 'Đăng nhập')
  expect(screen.getByLabelText('Email')).toBeInvalid()
  expect(posts()).toEqual([])

  fillIn('an@example.com', '', 'Đăng nhập')
  await clickLink('Tạo tài khoản')
  await screen.findByRole('heading', { name: 'Tạo tài khoản' })
  expect(screen.getByLabelText('Email')).toHaveValue('an@example.com')

  const password = screen.getByLabelText('Mật khẩu')
  expect(password).toHaveAttribute('type', 'password')
  fireEvent.click(screen.getByRole('button', { name: /^Hiện/ }))
  expect(password).toHaveAttribute('type', 'text')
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
  expect(screen.getByRole('link', { name: /^Sân thử/ })).toHaveAttribute(
    'href',
    '/admin/venues/san',
  )
  expect(screen.getByText('Chưa có đơn nào.')).toBeInTheDocument()
  const row = screen.getByRole('rowheader', { name: 'Phim thử' }).parentElement!
  expect(row).toHaveTextContent('80.000')
})

test('khách gặp hàng chờ thì đăng nhập rồi quay lại đúng suất để lấy chỗ', async () => {
  turn = { inside: false, ahead: 1, opensInMs: null }
  openPage('/sessions/1')
  await clickLink('Đăng nhập để xếp hàng')
  fillIn('an@example.com', PASSWORD, 'Đăng nhập')
  expect(await screen.findByText(/người trước bạn/)).toHaveTextContent('Còn 1 người trước bạn')
})

test('đang ở trang trả tiền mà hết giờ giữ và hết lượt thì nói là không còn giữ ghế', async () => {
  account = { email: 'an@example.com', role: 'USER' }
  turn = { inside: false, ahead: 1, opensInMs: null }
  openPage('/sessions/1/checkout')
  expect(
    await screen.findByRole('heading', { name: 'Bạn không giữ ghế nào của suất này' }),
  ).toBeInTheDocument()
})

test('quản trị bật hàng chờ, đổi số người rồi tắt', async () => {
  account = { email: 'quan-tri@example.com', role: 'ADMIN' }
  openPage('/admin')
  await clickLink('Hàng chờ')
  const toggle = await screen.findByRole('checkbox', { name: 'Bật hàng chờ' })
  expect(toggle).not.toBeChecked()

  fireEvent.click(toggle)
  const limit = await screen.findByRole('spinbutton', { name: 'Cho vào cùng lúc' })
  expect(limit).toHaveValue(100)
  fireEvent.change(limit, { target: { value: '20' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu' }))
  await waitFor(() => expect(queues[0]!.maxInside).toBe(20))
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Lưu' })).toBeNull())

  fireEvent.click(toggle)
  await waitFor(() => expect(screen.queryByRole('spinbutton')).toBeNull())
  expect(queues[0]!.maxInside).toBeNull()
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

/** Các bộ lọc đã gửi đi để tìm ghế. */
const searches = () =>
  requests
    .filter(({ path }) => path === '/api/sessions/1/recommendations')
    .map(({ init }) => JSON.parse(init!.body as string) as SeatWishes)

async function openAdvisor() {
  openPage('/sessions/1')
  fireEvent.click(await screen.findByRole('button', { name: 'Tư vấn ghế' }))
  return within(await screen.findByRole('dialog', { name: 'Tư vấn ghế' }))
}

async function say(sentence: string) {
  fireEvent.change(await screen.findByLabelText('Bạn muốn ngồi sao?'), {
    target: { value: sentence },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Tìm theo câu này' }))
}

const PARSED: ParsedWishes = {
  partySize: 2,
  budget: 200_000,
  budgetScope: 'TOTAL',
  mustSitTogether: true,
  distancePreference: 'FAR',
  priorities: ['CENTER'],
}

test('không có AI vẫn tư vấn được bằng bộ lọc, bấm gợi ý là chọn cả nhóm ghế', async () => {
  const dialog = await openAdvisor()
  expect(dialog.queryByLabelText('Bạn muốn ngồi sao?')).not.toBeInTheDocument()

  fireEvent.change(dialog.getByLabelText(/^Ngân sách/), { target: { value: '200.000' } })
  fireEvent.click(dialog.getByRole('button', { name: 'Tìm ghế' }))
  expect(dialog.getByText('Số tiền này là cho cả nhóm hay cho mỗi vé?')).toBeInTheDocument()
  expect(searches()).toEqual([])

  fireEvent.click(dialog.getByLabelText('Cả nhóm'))
  fireEvent.click(dialog.getByLabelText('Ít bị che'))
  fireEvent.click(dialog.getByRole('button', { name: 'Tìm ghế' }))

  expect(await dialog.findByText('Đáng tiền nhất, rẻ nhất')).toBeInTheDocument()
  expect(searches()).toEqual([
    {
      partySize: 2,
      budget: 200_000,
      budgetScope: 'TOTAL',
      mustSitTogether: true,
      distancePreference: 'ANY',
      priorities: ['CLEAR_VIEW'],
    },
  ])

  fireEvent.click(dialog.getByRole('button', { name: 'Xem chỗ này: Hàng B, ghế 1 và 2' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByText(/Đang chọn 2 ghế: 100\.000\s₫/)).toBeInTheDocument()
})

test('gõ một câu thì bộ lọc được điền theo và tìm luôn', async () => {
  parsed = PARSED
  const dialog = await openAdvisor()
  await say('2 người tổng 200k, ngồi giữa, xa xa')

  expect(await dialog.findByText('Hợp ý nhất')).toBeInTheDocument()
  expect(dialog.getByLabelText('Số người')).toHaveValue('2')
  expect(dialog.getByLabelText(/^Ngân sách \(/)).toHaveValue('200.000')
  expect(dialog.getByLabelText('Xa')).toBeChecked()
  expect(dialog.getByLabelText('Ngồi chính giữa')).toBeChecked()
  expect(searches()).toHaveLength(1)
  const asked = requests.find(({ path }) => path === '/api/advisor/parse')!
  expect(JSON.parse(asked.init!.body as string)).toEqual({
    text: '2 người tổng 200k, ngồi giữa, xa xa',
  })
})

test('gõ xong câu thì phím Enter là tìm, Shift+Enter là xuống dòng', async () => {
  parsed = PARSED
  const dialog = await openAdvisor()
  const sentence = await screen.findByLabelText('Bạn muốn ngồi sao?')
  fireEvent.change(sentence, { target: { value: '2 người tổng 200k' } })
  fireEvent.keyDown(sentence, { key: 'Enter', shiftKey: true })
  expect(requests.map(({ path }) => path)).not.toContain('/api/advisor/parse')

  fireEvent.keyDown(sentence, { key: 'Enter' })
  expect(await dialog.findByText('Hợp ý nhất')).toBeInTheDocument()
})

test('câu nói thiếu thì hỏi lại, trả lời xong mới tìm', async () => {
  parsed = { ...PARSED, partySize: null, budgetScope: 'UNKNOWN' }
  const dialog = await openAdvisor()
  await say('200k ngồi đâu được')

  expect(await dialog.findByText('Bạn đi mấy người?')).toBeInTheDocument()
  expect(dialog.getByLabelText('Số người')).toHaveFocus()
  expect(dialog.getByText('Số tiền này là cho cả nhóm hay cho mỗi vé?')).toBeInTheDocument()
  expect(searches()).toEqual([])

  fireEvent.change(dialog.getByLabelText('Số người'), { target: { value: '3' } })
  fireEvent.click(dialog.getByLabelText('Mỗi vé'))
  fireEvent.click(dialog.getByRole('button', { name: 'Tìm ghế' }))
  await dialog.findByText('Hợp ý nhất')
  expect(searches()[0]).toMatchObject({ partySize: 3, budgetScope: 'PER_TICKET' })
})

test.each([
  [503, /Chưa đọc được câu này/],
  [429, /Chờ một lát/],
])('AI trả lỗi %i thì bộ lọc vẫn dùng được', async (status, message) => {
  parsed = status
  const dialog = await openAdvisor()
  await say('2 người')
  expect(await dialog.findByText(message)).toBeInTheDocument()

  fireEvent.click(dialog.getByRole('button', { name: 'Tìm ghế' }))
  expect(await dialog.findByText('Nhìn đẹp nhất')).toBeInTheDocument()
})

test('không đủ tiền thì nói cần bao nhiêu, bấm một cái là nâng lên và tìm lại', async () => {
  const problem = { freeSeats: 6, longestRun: 2, splitHelps: false } as const
  advice = { options: [], problem: { ...problem, blocker: 'BUDGET', budgetNeeded: 100_000 } }
  const dialog = await openAdvisor()
  fireEvent.change(dialog.getByLabelText(/^Ngân sách/), { target: { value: '50.000' } })
  fireEvent.click(dialog.getByLabelText('Cả nhóm'))
  fireEvent.click(dialog.getByRole('button', { name: 'Tìm ghế' }))
  const raise = await dialog.findByRole('button', { name: /^Nâng lên 100\.000/ })

  advice = { options: [CHEAP_OPTION], problem: null }
  fireEvent.click(raise)
  expect(await dialog.findByText('Đáng tiền nhất, rẻ nhất')).toBeInTheDocument()
  expect(searches().map(({ budget }) => budget)).toEqual([50_000, 100_000])
})

test('sửa bộ lọc thì gợi ý cũ biến mất', async () => {
  const dialog = await openAdvisor()
  fireEvent.click(dialog.getByRole('button', { name: 'Tìm ghế' }))
  await dialog.findByText('Nhìn đẹp nhất')

  fireEvent.click(dialog.getByLabelText('Gần'))
  expect(dialog.queryByText('Nhìn đẹp nhất')).not.toBeInTheDocument()
})

test('câu không nói gì về chỗ ngồi thì không tự tìm bừa', async () => {
  parsed = {
    partySize: null,
    budget: null,
    budgetScope: null,
    mustSitTogether: true,
    distancePreference: 'ANY',
    priorities: [],
  }
  const dialog = await openAdvisor()
  await say('hôm nay trời đẹp')
  expect(await dialog.findByText(/^Chưa thấy số người/)).toBeInTheDocument()
  expect(searches()).toEqual([])
})

test('câu trả lời cho bộ lọc cũ về muộn thì bỏ đi, lần tìm mới vẫn đang chạy', async () => {
  const dialog = await openAdvisor()
  let answerFirst = () => {}
  searchGate = new Promise((resolve) => (answerFirst = resolve))
  fireEvent.click(dialog.getByRole('button', { name: 'Tìm ghế' }))
  fireEvent.click(dialog.getByLabelText('Gần'))

  let answerSecond = () => {}
  searchGate = new Promise((resolve) => (answerSecond = resolve))
  fireEvent.click(dialog.getByRole('button', { name: 'Tìm ghế' }))
  await act(async () => answerFirst())
  expect(dialog.queryByText('Hợp ý nhất')).not.toBeInTheDocument()
  expect(dialog.getByRole('button', { name: 'Đang tìm…' })).toBeInTheDocument()

  await act(async () => answerSecond())
  expect(await dialog.findByText('Hợp ý nhất')).toBeInTheDocument()
  expect(dialog.getByRole('region', { name: 'Gợi ý ghế' })).toHaveFocus()
})

test('suất vừa ngừng bán thì nói rõ, không bảo thử lại', async () => {
  const dialog = await openAdvisor()
  advice = null
  fireEvent.click(dialog.getByRole('button', { name: 'Tìm ghế' }))
  expect(await dialog.findByText('Suất này đã ngừng bán.')).toBeInTheDocument()
})
