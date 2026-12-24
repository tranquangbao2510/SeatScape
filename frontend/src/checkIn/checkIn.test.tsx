import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Account } from '../account/account'
import { openPage } from '../openPage'
import type { CheckIn, ScannedTicket, SessionAtDoor } from './checkIns'

/** Mã đang nằm trước camera, `null` là không có mã nào. */
let inView: string | null
let inPhoto: string | null
// jsdom không có canvas. Đọc mã từ hình thật được thử ở e2e/check-in.spec.ts.
vi.mock('./readQr', () => ({
  readQrFromVideo: () => inView,
  readQrFromPhoto: async () => inPhoto,
}))

const TICKET: ScannedTicket = {
  id: 12,
  sessionId: 1,
  title: 'Phim thử',
  venueName: 'Phòng thử',
  startsAt: '2026-12-26T12:30:00Z',
  seat: { section: 'MAIN', row: 'C', number: 7 },
  usedAt: '2026-12-26T12:02:11Z',
  returnedAt: null,
  cancelledAt: null,
}
const ADMITTED: CheckIn = {
  result: 'ADMITTED',
  ticket: TICKET,
  attendance: { tickets: 5, admitted: 3 },
}

let account: Account | null
/** Câu trả lời cho lần quét tiếp theo. Số là mã lỗi, `null` là mất mạng. */
let answer: CheckIn | number | null
let startsAt: string
let sessions: SessionAtDoor[]
/** Các mã đã gửi lên backend. */
let scanned: string[]

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString()

beforeEach(() => {
  account = { email: 'admin@example.com', role: 'ADMIN' }
  answer = ADMITTED
  startsAt = hoursFromNow(1)
  sessions = []
  scanned = []
  inView = null
  inPhoto = null
  Object.assign(navigator, { mediaDevices: undefined })
  document.cookie = 'XSRF-TOKEN=ma-csrf'
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    if (path === '/api/auth/me') return Response.json({ user: account })
    if (path === '/api/admin/sessions/at-door') return Response.json(sessions)
    if (path === '/api/sessions/1') return Response.json({ ...TICKET, id: 1, startsAt })
    if (path !== '/api/admin/sessions/1/check-ins') return new Response(null, { status: 404 })
    if (init?.method !== 'POST') return Response.json({ tickets: 5, admitted: 2 })
    scanned.push((JSON.parse(init.body as string) as { code: string }).code)
    if (answer === null) throw new TypeError('Failed to fetch')
    if (typeof answer === 'number') return new Response(null, { status: answer })
    return Response.json(answer)
  })
})

function plugInCamera(getUserMedia: () => Promise<MediaStream>) {
  vi.stubGlobal('isSecureContext', true)
  Object.assign(navigator, { mediaDevices: { getUserMedia } })
}

const workingCamera = () =>
  plugInCamera(async () => {
    const track = Object.assign(new EventTarget(), { stop: () => {} })
    return { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream
  })

async function typeCode(code: string) {
  fireEvent.change(await screen.findByLabelText('Mã vé'), { target: { value: code } })
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra' }))
}

const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))

test('vé hợp lệ thì cho vào, và số người đã vào tăng theo', async () => {
  openPage('/admin/check-in/1')
  expect(await screen.findByText(/^Đã vào/)).toHaveTextContent('Đã vào 2 trên 5 vé')
  await typeCode('ma-ve')

  expect(await screen.findByRole('heading', { name: 'Vé hợp lệ, cho vào' })).toBeInTheDocument()
  expect(screen.getByText(/^Ghế C7/)).toBeInTheDocument()
  expect(screen.queryByText('Không cho vào.')).not.toBeInTheDocument()
  expect(scanned).toEqual(['ma-ve'])
  // Máy quét cầm tay gõ tiếp vào ô này, nên phải trống sẵn.
  expect(screen.getByLabelText('Mã vé')).toHaveValue('')

  fireEvent.click(screen.getByRole('button', { name: 'Quét vé tiếp' }))
  expect(screen.queryByRole('heading', { name: /^Vé/ })).not.toBeInTheDocument()
  expect(screen.getByText(/^Đã vào/)).toHaveTextContent('Đã vào 3 trên 5 vé')
})

test.each<[Partial<CheckIn>, string, RegExp]>([
  [{ result: 'ALREADY_USED' }, 'Vé đã dùng', /^Đã vào lúc 19:02:11, Thứ Bảy, 26\/12\/2026/],
  [{ result: 'WRONG_SESSION' }, 'Vé của suất khác', /Phim thử, 19:30, Thứ Bảy.*Phòng thử/],
  [
    { result: 'CANCELLED', ticket: { ...TICKET, cancelledAt: '2026-12-25T03:05:09Z' } },
    'Vé đã bị huỷ',
    /^Đã huỷ và hoàn tiền lúc 10:05:09, Thứ Sáu, 25\/12\/2026/,
  ],
  [{ result: 'UNKNOWN', ticket: null }, 'Vé giả hoặc sai mã', /^Không có vé nào mang mã này/],
])('%o thì không cho vào và nói vì sao', async (change, title, detail) => {
  answer = { ...ADMITTED, ...change }
  openPage('/admin/check-in/1')
  await typeCode('ma-ve')
  expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
  expect(screen.getByText('Không cho vào.')).toBeInTheDocument()
  expect(screen.getByText(detail)).toBeInTheDocument()
})

test('vé từng được trả lại thì vẫn cho vào, nhưng người ở cửa được báo', async () => {
  answer = { ...ADMITTED, ticket: { ...TICKET, returnedAt: '2026-12-26T12:01:00Z' } }
  openPage('/admin/check-in/1')
  await typeCode('ma-ve')
  expect(await screen.findByRole('heading', { name: 'Vé hợp lệ, cho vào' })).toBeInTheDocument()
  expect(screen.getByText(/từng quét nhầm, được trả lại lúc 19:01:00/)).toBeInTheDocument()
})

test('vé vừa quét còn trước camera thì không bị quét lại, đưa ra rồi đưa vào mới tính', async () => {
  workingCamera()
  openPage('/admin/check-in/1')
  await screen.findByText('Đưa mã QR trên vé vào hình.')
  inView = 've-1'
  await screen.findByRole('heading', { name: 'Vé hợp lệ, cho vào' })
  // Đang hiện kết quả thì không đọc tiếp, dù vé khác lọt vào hình.
  inView = 've-2'
  await wait(300)
  expect(scanned).toEqual(['ve-1'])

  inView = 've-1'
  fireEvent.click(screen.getByRole('button', { name: 'Quét vé tiếp' }))
  await screen.findByText(/^Vé này vừa quét rồi/)
  await wait(1200)
  expect(scanned).toEqual(['ve-1'])

  inView = null
  await screen.findByText('Đưa mã QR trên vé vào hình.', undefined, { timeout: 2000 })
  inView = 've-1'
  await waitFor(() => expect(scanned).toEqual(['ve-1', 've-1']))
})

test('hai vé cùng nằm trong hình thì mỗi vé quét một lần, không quay lại báo vé đầu đã dùng', async () => {
  workingCamera()
  openPage('/admin/check-in/1')
  const next = () => screen.findByRole('button', { name: 'Quét vé tiếp' })
  inView = 've-1'
  fireEvent.click(await next())
  inView = 've-2'
  await waitFor(() => expect(scanned).toEqual(['ve-1', 've-2']))
  fireEvent.click(await next())
  // Mỗi khung hình chỉ đọc ra một mã, lúc thì vé này, lúc thì vé kia.
  inView = 've-1'
  await screen.findByText(/^Vé này vừa quét rồi/)
  inView = 've-2'
  await wait(300)
  expect(scanned).toEqual(['ve-1', 've-2'])
})

test('vé kế tiếp thì quét được ngay', async () => {
  workingCamera()
  openPage('/admin/check-in/1')
  inView = 've-1'
  fireEvent.click(await screen.findByRole('button', { name: 'Quét vé tiếp' }))
  inView = 've-2'
  await waitFor(() => expect(scanned).toEqual(['ve-1', 've-2']))
})

test('rời trang thì tắt camera, kể cả khi camera mở xong sau lúc rời', async () => {
  const stop = vi.fn()
  let open: (stream: MediaStream) => void
  plugInCamera(() => new Promise((resolve) => (open = resolve)))
  const router = openPage('/admin/check-in/1')
  await screen.findByText('Đang mở camera…')
  await act(() => router.navigate('/admin/check-in'))
  await act(async () => open({ getTracks: () => [{ stop }] } as unknown as MediaStream))
  expect(stop).toHaveBeenCalled()
})

test('không dùng được camera thì nói lý do, vẫn chọn ảnh được', async () => {
  plugInCamera(async () => {
    throw new DOMException('', 'NotAllowedError')
  })
  openPage('/admin/check-in/1')
  expect(await screen.findByRole('alert')).toHaveTextContent('chưa được phép dùng camera')
  workingCamera()
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  await screen.findByText('Đưa mã QR trên vé vào hình.')

  const photo = { target: { files: [new File([''], 've.jpg')] } }
  fireEvent.change(screen.getByLabelText('Chụp hoặc chọn ảnh mã QR'), photo)
  expect(await screen.findByRole('alert')).toHaveTextContent('Không thấy mã QR nào trong ảnh')
  inPhoto = 've-3'
  fireEvent.change(screen.getByLabelText('Chụp hoặc chọn ảnh mã QR'), photo)
  await screen.findByRole('heading', { name: 'Vé hợp lệ, cho vào' })
  expect(scanned).toEqual(['ve-3'])
})

test('mở bằng http từ điện thoại thì nói vì sao không có camera', async () => {
  vi.stubGlobal('isSecureContext', false)
  openPage('/admin/check-in/1')
  expect(await screen.findByRole('alert')).toHaveTextContent('mở bằng https')
  expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument()
})

test('mất mạng thì không được hiểu là vé hợp lệ hay vé giả', async () => {
  answer = null
  openPage('/admin/check-in/1')
  await typeCode('ma-ve')
  expect(await screen.findByRole('heading', { name: 'Chưa kiểm tra được' })).toBeInTheDocument()

  answer = ADMITTED
  await typeCode('ma-ve')
  expect(await screen.findByRole('heading', { name: 'Vé hợp lệ, cho vào' })).toBeInTheDocument()
})

test('phiên hết hạn giữa chừng thì đưa tới trang đăng nhập', async () => {
  answer = 401
  const router = openPage('/admin/check-in/1')
  await typeCode('ma-ve')
  await screen.findByRole('heading', { name: 'Đăng nhập' })
  expect(router.state.location.state).toEqual({ from: '/admin/check-in/1' })
})

test('chọn suất, suất còn lâu mới diễn thì nhắc trước khi quét', async () => {
  const show = { venueName: 'Phòng thử', soldSeats: 4 }
  sessions = [
    { ...show, id: 4, title: 'Đang diễn', startsAt: hoursFromNow(-1) },
    { ...show, id: 1, title: 'Tuần sau', startsAt: hoursFromNow(150) },
  ]
  startsAt = sessions[1]!.startsAt
  openPage('/admin/check-in')
  expect(await screen.findByRole('link', { name: /Đang diễn/ })).toBeInTheDocument()

  fireEvent.click(screen.getByRole('link', { name: /Tuần sau/ }))
  expect(await screen.findByText(/Suất này còn lâu mới diễn/)).toBeInTheDocument()
})

test('nhân viên soát được vé, không mở được trang quản trị nào khác', async () => {
  account = { email: 'binh@example.com', role: 'STAFF' }
  const router = openPage('/admin/check-in/1')
  await typeCode('ma-ve')
  await screen.findByRole('heading', { name: 'Vé hợp lệ, cho vào' })

  // Không trả được vé thì phải biết nhờ ai.
  expect(screen.getByText(/^Báo số vé cho quản trị/)).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Trả vé/ })).not.toBeInTheDocument()

  const closed = ['/admin', '/admin/stats', '/admin/staff', '/admin/venues/san']
  for (const path of [...closed, '/admin/check-in/1/returns']) {
    await act(() => router.navigate(path))
    expect(screen.getByText('Tài khoản này không xem được trang này')).toBeInTheDocument()
  }
})

test('bị gỡ quyền giữa chừng thì nói không vào được, không nói là mất kết nối', async () => {
  account = { email: 'binh@example.com', role: 'STAFF' }
  openPage('/admin/check-in/1')
  await screen.findByLabelText('Mã vé')
  account = { email: 'binh@example.com', role: 'USER' }
  answer = 403
  await typeCode('ma-ve')
  expect(await screen.findByText('Tài khoản này không xem được trang này')).toBeInTheDocument()
})

test('người mua không mở được trang soát vé', async () => {
  account = { email: 'an@example.com', role: 'USER' }
  openPage('/admin/check-in/1')
  expect(await screen.findByText('Tài khoản này không xem được trang này')).toBeInTheDocument()
})

test('máy quét cầm tay bắn vé sau khi vé trước chưa xong: mã đó còn nguyên và không dính vào mã kế tiếp', async () => {
  let reply = () => {}
  const fetchNow = fetch
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    const response = await fetchNow(path, init)
    if (init?.method === 'POST') await new Promise<void>((resolve) => (reply = resolve))
    return response
  })
  openPage('/admin/check-in/1')
  await typeCode('ma-1')
  await typeCode('ma-2')
  const input = screen.getByLabelText<HTMLInputElement>('Mã vé')
  expect(scanned).toEqual(['ma-1'])
  expect(input).toHaveValue('ma-2')
  // Đang bôi đen cả ô, nên máy quét gõ gì tiếp là thay hẳn mã cũ.
  expect([input.selectionStart, input.selectionEnd]).toEqual([0, 4])

  await act(async () => reply())
  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra' }))
  expect(scanned).toEqual(['ma-1', 'ma-2'])
  await act(async () => reply())
})

test('bấm quét vé tiếp thì con trỏ về lại ô nhập, để máy quét cầm tay gõ tiếp được', async () => {
  openPage('/admin/check-in/1')
  ;(await screen.findByLabelText('Mã vé')).focus()
  await typeCode('ma-1')
  fireEvent.click(await screen.findByRole('button', { name: 'Quét vé tiếp' }))
  expect(screen.getByLabelText('Mã vé')).toHaveFocus()
})

test('bộ gõ tiếng Việt làm hỏng mã thì nhắc tắt đi, không kết luận là vé giả', async () => {
  openPage('/admin/check-in/1')
  await typeCode('fâ8b4543-đ82a')
  expect(screen.getByText(/Hãy tắt bộ gõ tiếng Việt/)).toBeInTheDocument()
  expect(scanned).toEqual([])

  await typeCode('faa8b4543-dd82a')
  await screen.findByRole('heading', { name: 'Vé hợp lệ, cho vào' })
  expect(screen.queryByText(/Hãy tắt bộ gõ tiếng Việt/)).not.toBeInTheDocument()
})
