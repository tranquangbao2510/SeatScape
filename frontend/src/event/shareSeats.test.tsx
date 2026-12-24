import { act, fireEvent, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { openPage } from '../openPage'
import { hasWebGL } from '../venue/hasWebGL'
import type VenueScene from '../venue/scene/VenueScene'
import { seatCode } from '../venue/seatSelection'
import { cinemaLayout } from '../venue/testLayout'
import type { Availability } from './holds'
import { readSeatLink } from './seatLink'

vi.mock('../venue/hasWebGL')
// jsdom không có WebGL. Hình 3D thật được kiểm tra ở e2e/share.spec.ts.
vi.mock('../venue/scene/VenueScene', () => ({
  default: ({
    selectedSeats,
    sharedSeats,
    viewedSeat,
    comparedSeats,
  }: ComponentProps<typeof VenueScene>) => (
    <p>
      camera:{' '}
      {comparedSeats?.map(seatCode).join(' và ') ??
        (viewedSeat ? seatCode(viewedSeat) : 'toàn cảnh')}
      ; chọn: {selectedSeats.map(seatCode).join(' ')}; bạn bè gửi:{' '}
      {sharedSeats?.map(seatCode).join(' ')}
    </p>
  ),
}))

// Mỗi hàng hai ghế: A1 là 1, A2 là 2, B1 là 3, B2 là 4, C1 là 5, C2 là 6.
const LAYOUT = cinemaLayout(3)
let availability: Availability
let mustQueue: boolean
let copied: string[]

beforeEach(() => {
  vi.mocked(hasWebGL).mockReturnValue(true)
  availability = {
    onSale: true,
    opensInMs: null,
    isCancelled: false,
    layoutRevision: 1,
    sessionRevision: 0,
    maxSeats: 3,
    held: [],
    sold: [],
    myHold: null,
    visitMsLeft: null,
  }
  mustQueue = false
  copied = []
  vi.stubGlobal('navigator', {
    ...navigator,
    clipboard: { writeText: async (text: string) => void copied.push(text) },
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      switch (path) {
        case '/api/auth/me':
          return Response.json({ user: null })
        case '/api/sessions/1':
          return Response.json({
            id: 1,
            eventId: 7,
            title: 'Phim thử',
            type: 'MOVIE',
            venueName: 'Phòng thử',
            startsAt: '2026-12-26T07:00:00Z',
            onSale: availability.onSale,
            cancelReason: null,
          })
        case '/api/sessions/1/layout':
          return Response.json(LAYOUT)
        case '/api/sessions/1/prices':
          return Response.json(LAYOUT.seats.map(({ id }) => ({ seatId: id, price: 50_000 })))
        case '/api/sessions/1/availability':
          return mustQueue
            ? Response.json({ mustQueue: true }, { status: 403 })
            : Response.json(availability)
        default:
          return new Response(null, { status: 404 })
      }
    }),
  )
})

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const shared = () => within(screen.getByRole('group', { name: 'Ghế bạn bè gửi' }))
const scene = (text: string) => screen.findByText(text)

test('chỉ nhận ghế viết đúng dạng số, và chỉ ngồi ở ghế có trong link', () => {
  expect(readSeatLink('?seats=5,6,5,x,-1,1e3&view=6')).toEqual({ seatIds: [5, 6], viewedIds: [6] })
  expect(readSeatLink('?seats=5&view=9')).toEqual({ seatIds: [5], viewedIds: [] })
  expect(readSeatLink('?seats=1,2,3&view=1,2,3').viewedIds).toEqual([])
  expect(readSeatLink('?view=1')).toEqual({ seatIds: [], viewedIds: [] })
  expect(readSeatLink('')).toEqual({ seatIds: [], viewedIds: [] })
})

test('bạn bè mở link thì ngồi đúng ghế người gửi đang ngồi, rồi chọn luôn được các ghế đó', async () => {
  const router = openPage('/sessions/1?seats=3,4&view=4')
  expect(await scene('camera: B2; chọn: ; bạn bè gửi: B1 B2')).toBeInTheDocument()
  expect(screen.getByRole('alert')).toBeEmptyDOMElement()

  fireEvent.click(button('Về toàn cảnh (Esc)'))
  await scene('camera: toàn cảnh; chọn: ; bạn bè gửi: B1 B2')
  // Tải lại trang thì vẫn còn ghế, nhưng không bị đưa vào ghế lần nữa.
  expect(router.state.location.search).toBe('?seats=3,4')

  fireEvent.click(button('Chọn 2 ghế'))
  await scene('camera: toàn cảnh; chọn: B1 B2; bạn bè gửi:')
  expect(screen.queryByRole('group', { name: 'Ghế bạn bè gửi' })).not.toBeInTheDocument()
  expect(button('Xem từ: Hàng B, ghế 1')).toHaveFocus()
})

test('từ ghế trong link sang ghế khác rồi bấm lùi thì về toàn cảnh, không rời trang', async () => {
  const router = openPage('/sessions/1?seats=3,4&view=4')
  await scene('camera: B2; chọn: ; bạn bè gửi: B1 B2')
  fireEvent.click(button('Xem từ: Hàng B, ghế 1'))
  await scene('camera: B1; chọn: ; bạn bè gửi: B1 B2')

  await act(() => router.navigate(-1))
  await scene('camera: toàn cảnh; chọn: ; bạn bè gửi: B1 B2')
  expect(router.state.location.pathname + router.state.location.search).toBe(
    '/sessions/1?seats=3,4',
  )
})

test('link gửi lúc đang so sánh thì mở ra cũng là so sánh', async () => {
  openPage('/sessions/1?seats=1,6&view=1,6')
  await scene('camera: A1 và C2; chọn: ; bạn bè gửi: A1 C2')
  expect(screen.getByRole('region', { name: 'So sánh góc nhìn' })).toBeInTheDocument()
})

test('ghế đã có người giữ hay đã bán vẫn xem được, có nói rõ, và không chọn được', async () => {
  availability = { ...availability, held: [3], sold: [4] }
  openPage('/sessions/1?seats=3,4,5,99&view=3')
  await scene('camera: B1; chọn: ; bạn bè gửi: B1 B2 C1')
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Ghế B1 đang có người giữ, có thể là chính người gửi link. Ghế B2 đã bán, có thể người gửi link đã mua. 1 ghế trong link không còn trong sơ đồ.',
  )
  expect(button('Xem từ: Hàng B, ghế 2, đã bán')).toBeInTheDocument()

  fireEvent.click(shared().getByRole('button', { name: 'Chọn 1 ghế' }))
  await scene('camera: B1; chọn: C1; bạn bè gửi: B1 B2')
  expect(shared().queryByRole('button', { name: /^Chọn/ })).not.toBeInTheDocument()
})

test('suất đã qua thì vẫn xem được ghế, nói rõ là ngừng bán', async () => {
  availability = { ...availability, onSale: false }
  openPage('/sessions/1?seats=3&view=3')
  await scene('camera: B1; chọn: ; bạn bè gửi: B1')
  expect(screen.getByRole('alert')).toHaveTextContent('Suất này đã ngừng bán.')
  expect(screen.queryByRole('button', { name: /^Chọn/ })).not.toBeInTheDocument()
})

test('suất có hàng chờ thì nói là tới lượt sẽ thấy ghế bạn bè gửi', async () => {
  mustQueue = true
  openPage('/sessions/1?seats=3&view=3')
  expect(await screen.findByText('Đăng nhập để xếp hàng')).toBeInTheDocument()
  expect(screen.getByText(/^Bạn bè gửi cho bạn vài ghế/)).toBeInTheDocument()
})

test('máy không vẽ được 3D thì thấy ghế bạn bè gửi trên sơ đồ', async () => {
  vi.mocked(hasWebGL).mockReturnValue(false)
  openPage('/sessions/1?seats=3&view=3')
  expect(await screen.findByRole('gridcell', { name: /^Hàng B, ghế 1.*bạn bè gửi$/ })).toBeVisible()
  expect(shared().getByText('B1')).toBeInTheDocument()
})

test('đang chọn gần đủ thì không nhận thêm quá số ghế cho phép', async () => {
  sessionStorage.setItem('seatscape.selection.1', '[1,2]')
  openPage('/sessions/1?seats=3,4')
  await scene('camera: toàn cảnh; chọn: A1 A2; bạn bè gửi: B1 B2')
  fireEvent.click(button('Chọn 2 ghế'))
  expect(screen.getByText(/^Chỉ chọn được tối đa 3 ghế/)).toBeInTheDocument()
  await scene('camera: toàn cảnh; chọn: A1 A2; bạn bè gửi: B1 B2')
})

test('bấm gửi thì chép link có đúng ghế và góc nhìn, không có gì khác', async () => {
  sessionStorage.setItem('seatscape.selection.1', '[3,4]')
  openPage('/sessions/1')
  await scene('camera: toàn cảnh; chọn: B1 B2; bạn bè gửi:')
  fireEvent.click(button('Gửi bạn bè'))
  expect(await screen.findByRole('button', { name: 'Đã chép link' })).toBeInTheDocument()

  fireEvent.click(button('Xem từ: Hàng B, ghế 2'))
  // Góc nhìn đổi thì link vừa chép đã cũ.
  fireEvent.click(button('Gửi bạn bè'))
  await screen.findByRole('button', { name: 'Đã chép link' })
  fireEvent.click(button(/^So sánh/))
  fireEvent.click(button('Gửi bạn bè'))
  await screen.findByRole('button', { name: 'Đã chép link' })
  expect(copied).toEqual([
    `${location.origin}/sessions/1?seats=3,4`,
    `${location.origin}/sessions/1?seats=3,4&view=4`,
    `${location.origin}/sessions/1?seats=3,4&view=3,4`,
  ])
})
