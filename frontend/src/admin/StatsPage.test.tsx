import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { openPage } from '../openPage'
import type { SalesStats } from './stats'

const days = Array.from({ length: 30 }, (_, i) => ({
  date: new Date(Date.UTC(2026, 10, 25 + i)).toISOString().slice(0, 10),
  sold: 0,
  revenue: 0,
}))
const STATS: SalesStats = {
  events: [
    { id: 1, title: 'Đêm Nhạc' },
    { id: 2, title: 'Phim Thử' },
  ],
  sessions: [
    {
      id: 10,
      eventId: 1,
      title: 'Đêm Nhạc',
      venueName: 'Nhà hát',
      startsAt: '2026-12-26T13:00:00Z',
      seats: 300,
      sold: 30,
      revenue: 30_000_000,
    },
    {
      id: 11,
      eventId: 2,
      title: 'Phim Thử',
      venueName: 'Rạp',
      startsAt: '2026-12-27T13:00:00Z',
      seats: 100,
      sold: 10,
      revenue: 1_000_000,
    },
  ],
  sections: [
    { venueName: 'Nhà hát', section: 'Sàn', seats: 200, sold: 0, revenue: 0 },
    { venueName: 'Nhà hát', section: 'Tầng 1', seats: 100, sold: 30, revenue: 30_000_000 },
    { venueName: 'Rạp', section: 'MAIN', seats: 100, sold: 10, revenue: 1_000_000 },
  ],
  days: [...days.slice(0, 29), { ...days[29]!, sold: 40, revenue: 31_000_000 }],
  refunds: { tickets: 0, amount: 0 },
}

let asked: string[]
let answer: (url: URL) => Response | Promise<Response>

beforeEach(() => {
  asked = []
  answer = () => Response.json(STATS)
  vi.stubGlobal('fetch', async (path: string) => {
    if (path === '/api/auth/me') {
      return Response.json({ user: { email: 'a@example.com', role: 'ADMIN' } })
    }
    asked.push(path)
    return answer(new URL(path, 'http://localhost'))
  })
})

const rowsOf = (name: string) =>
  within(screen.getByRole('region', { name }))
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.textContent)

test('tổng cộng, khu bán chạy và từng sự kiện', async () => {
  openPage('/admin/stats')

  const totals = (await screen.findByText('Doanh thu', { selector: 'dt' })).closest('dl')!
  expect(totals).toHaveTextContent(/31\.000\.000/)
  expect(totals).toHaveTextContent('Lấp đầy10%trên 400 ghế của 2 suất')
  expect(totals).toHaveTextContent(/775\.000/)
  expect(totals).not.toHaveTextContent('Đã hoàn')

  const sections = rowsOf('Khu bán chạy')
  expect(sections[0]).toMatch(/^Tầng 1Nhà hát30%/)
  // Phòng chỉ có một khu thì không hiện mã khu.
  expect(sections[1]).toMatch(/^Cả phòngRạp10%/)
  expect(sections[2]).toMatch(/^SànNhà hát0%/)

  expect(rowsOf('Từng sự kiện')[0]).toMatch(/^Đêm Nhạc1 suất10%/)
  expect(screen.getByText(/^Cao nhất:/)).toHaveTextContent('Thứ Năm, 24/12')
})

test('chọn sự kiện thì hỏi lại backend, số cũ đứng yên tới khi có số mới', async () => {
  const router = openPage('/admin/stats?when=UPCOMING')
  await screen.findByRole('heading', { name: 'Từng sự kiện' })
  expect(asked).toEqual(['/api/admin/stats?when=UPCOMING'])

  let release!: (response: Response) => void
  answer = () => new Promise((resolve) => (release = resolve))
  fireEvent.change(screen.getByLabelText('Sự kiện'), { target: { value: '1' } })

  await waitFor(() => expect(asked.at(-1)).toBe('/api/admin/stats?when=UPCOMING&eventId=1'))
  expect(router.state.location.search).toBe('?when=UPCOMING&eventId=1')
  expect(screen.getByRole('heading', { name: 'Từng sự kiện' })).toBeInTheDocument()

  release(Response.json({ ...STATS, sessions: STATS.sessions.slice(0, 1) }))
  await screen.findByRole('heading', { name: 'Từng suất diễn' })
  expect(rowsOf('Từng suất diễn')[0]).toMatch(/^20:00, Thứ Bảy, 26\/12\/2026Nhà hát/)
})

test('bấm tên sự kiện trong bảng là xem riêng sự kiện đó, giữ nguyên bộ lọc kia', async () => {
  const router = openPage('/admin/stats?when=UPCOMING')
  fireEvent.click(await screen.findByRole('link', { name: 'Phim Thử' }))
  await waitFor(() => expect(router.state.location.search).toBe('?when=UPCOMING&eventId=2'))
  expect(screen.getByLabelText('Sự kiện')).toHaveValue('2')
})

test('bấm chỗ nào trên dòng của sự kiện cũng được, không phải nhắm vào cái tên', async () => {
  const router = openPage('/admin/stats')
  const name = await screen.findByRole('link', { name: 'Phim Thử' })
  const [firstCell] = within(name.closest('tr')!).getAllByRole('cell')
  fireEvent.click(firstCell!)
  await waitFor(() => expect(router.state.location.search).toBe('?eventId=2'))
})

test('tải Excel đúng phần đang lọc, hỏng thì nói và bấm lại được', async () => {
  const saved: string[] = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    saved.push(this.download)
  })
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }),
  )
  openPage('/admin/stats?when=PAST')
  const button = await screen.findByRole('button', { name: 'Tải Excel' })

  answer = () => new Response(null, { status: 500 })
  fireEvent.click(button)
  expect(await screen.findByRole('alert')).toHaveTextContent('Chưa tải được file Excel')
  expect(saved).toEqual([])

  answer = () => new Response('file')
  fireEvent.click(button)
  await waitFor(() => expect(saved).toHaveLength(1))
  expect(saved[0]).toMatch(/^seatscape-thong-ke-\d{4}-\d{2}-\d{2}\.xlsx$/)
  expect(asked.at(-1)).toBe('/api/admin/stats/export?when=PAST')
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
})

test('chưa bán được gì, và không có suất nào', async () => {
  answer = (url) =>
    Response.json(
      url.searchParams.has('when')
        ? { ...STATS, sessions: [], sections: [] }
        : {
            ...STATS,
            sessions: STATS.sessions.map((it) => ({ ...it, sold: 0, revenue: 0 })),
            days,
          },
    )
  openPage('/admin/stats')
  expect(await screen.findByText('Không bán được vé nào trong 30 ngày gần nhất.')).toBeVisible()
  expect(screen.queryByText('Trung bình một vé')).not.toBeInTheDocument()

  fireEvent.change(screen.getByLabelText('Suất diễn'), { target: { value: 'PAST' } })
  expect(await screen.findByText('Không có suất nào như vậy.')).toBeVisible()
  // Vẫn còn bộ lọc để chọn lại.
  expect(screen.getByLabelText('Suất diễn')).toHaveValue('PAST')
})

test('có vé bị huỷ thì ghi tiền đã hoàn, kể cả khi mọi suất đều bị huỷ', async () => {
  const refunds = { tickets: 1200, amount: 96_000_000 }
  answer = (url) =>
    Response.json({ ...STATS, refunds, ...(url.searchParams.has('when') && { sessions: [] }) })
  openPage('/admin/stats')
  const label = await screen.findByText('Đã hoàn (mô phỏng)')
  expect(label.parentElement).toHaveTextContent(/96\.000\.000\s₫1\.200 vé bị huỷ/)

  fireEvent.change(screen.getByLabelText('Suất diễn'), { target: { value: 'PAST' } })
  expect(await screen.findByText('Không có suất nào như vậy.')).toBeVisible()
  expect(screen.getByText('Đã hoàn (mô phỏng)')).toBeVisible()
})

test('không tải được thì có nút tải lại', async () => {
  answer = () => new Response(null, { status: 500 })
  openPage('/admin/stats')
  expect(await screen.findByRole('heading', { name: 'Không tải được thống kê' })).toBeVisible()
  answer = () => Response.json(STATS)
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }))
  expect(await screen.findByRole('heading', { name: 'Khu bán chạy' })).toBeVisible()
})

test('chưa đăng nhập mà mở link có bộ lọc thì đăng nhập xong vẫn còn bộ lọc', async () => {
  vi.stubGlobal('fetch', async () => Response.json({ user: null }))
  const router = openPage('/admin/stats?eventId=2&when=PAST')
  await screen.findByRole('heading', { name: 'Đăng nhập' })
  expect(router.state.location.state).toEqual({ from: '/admin/stats?eventId=2&when=PAST' })
})

test('vé 0 đồng vẫn là vé đã bán, không nói là không bán được vé nào', async () => {
  answer = () =>
    Response.json({ ...STATS, days: [...days.slice(0, 29), { ...days[29]!, sold: 12 }] })
  openPage('/admin/stats')
  expect(await screen.findByText('Chỉ có 12 vé miễn phí trong 30 ngày gần nhất.')).toBeVisible()
})
