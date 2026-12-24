import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { openPage } from '../openPage'

const FILM = {
  id: 1,
  title: 'Tiệm Đồng Hồ Ngược',
  type: 'MOVIE',
  description: '',
  durationMinutes: 90,
  sessions: [
    { startsAt: '2030-06-01T03:00:00Z', minPrice: 55_000, opensAt: null },
    { startsAt: '2030-06-02T03:00:00Z', minPrice: 80_000, opensAt: null },
  ],
}
const CONCERT = {
  ...FILM,
  id: 2,
  title: 'Đêm Gió Bến Sông',
  type: 'CONCERT',
  sessions: [{ startsAt: '2030-06-07T12:30:00Z', minPrice: 200_000, opensAt: null }],
}

let events: unknown[]

beforeEach(() => {
  events = [FILM, CONCERT]
  vi.stubGlobal('fetch', async (path: string) =>
    Response.json(path === '/api/events' ? events : path === '/api/auth/me' ? { user: null } : []),
  )
})

const titles = () => screen.queryAllByRole('heading', { level: 3 }).map((it) => it.textContent)
const search = () => screen.getByRole<HTMLInputElement>('searchbox', { name: 'Tên sự kiện' })
const choose = (name: string, value: string) =>
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } })
const clear = () => fireEvent.click(screen.getByRole('button', { name: 'Bỏ lọc' }))

async function openHome(path = '/') {
  const router = openPage(path)
  await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull())
  return router
}

test('gõ không dấu là lọc ngay, địa chỉ trang nhớ theo mà không thêm bước lùi', async () => {
  const router = await openHome()
  expect(titles()).toEqual([FILM.title, CONCERT.title])
  expect(screen.queryByRole('button', { name: 'Bỏ lọc' })).toBeNull()

  search().focus()
  fireEvent.change(search(), { target: { value: 'dong ho' } })
  await waitFor(() => expect(titles()).toEqual([FILM.title]))
  expect(search()).toHaveFocus()
  expect(router.state.location.search).toBe('?q=dong+ho')
  expect(router.state.historyAction).toBe('REPLACE')
  expect(screen.getByRole('status')).toHaveTextContent('Có 1 sự kiện')
})

test('chọn ngày thì thẻ ghi đúng suất và giá của ngày đó', async () => {
  await openHome()
  choose('Ngày', '2030-06-02')
  await waitFor(() => expect(titles()).toEqual([FILM.title]))
  expect(screen.getByText('Gần nhất: Chủ Nhật, 2/6')).toBeInTheDocument()
  expect(screen.getByText(/^Từ 80\.000/)).toBeInTheDocument()
})

test('không có gì khớp thì nói rõ, bỏ lọc là về đủ và ô tìm trống', async () => {
  const router = await openHome()
  fireEvent.change(search(), { target: { value: 'dem' } })
  choose('Loại', 'MOVIE')
  expect(await screen.findByText('Không có sự kiện nào như vậy.')).toBeInTheDocument()

  clear()
  await waitFor(() => expect(titles()).toHaveLength(2))
  expect(search()).toHaveValue('')
  expect(screen.getByRole('combobox', { name: 'Loại' })).toHaveValue('')
  expect(router.state.location.search).toBe('')
  expect(screen.getByRole('heading', { name: 'Sự kiện sắp diễn' })).toHaveFocus()
})

test('mở link có sẵn bộ lọc, kể cả ngày không còn suất nào', async () => {
  await openHome('/?q=gio&type=CONCERT&maxPrice=200000')
  expect(titles()).toEqual([CONCERT.title])
  expect(search()).toHaveValue('gio')
  expect(screen.getByRole('combobox', { name: 'Giá vé' })).toHaveValue('200000')

  choose('Ngày', '')
  clear()
  await waitFor(() => expect(titles()).toHaveLength(2))
})

test('ngày trong link đã hết suất thì ô ngày vẫn ghi đúng ngày đó', async () => {
  await openHome('/?date=2029-01-01')
  expect(screen.getByText('Không có sự kiện nào như vậy.')).toBeInTheDocument()
  expect(screen.getByRole('combobox', { name: 'Ngày' })).toHaveDisplayValue('Thứ Hai, 1/1')
})

test('bấm link về trang chủ thì hết lọc', async () => {
  const router = await openHome('/?q=gio')
  await router.navigate('/')
  await waitFor(() => expect(titles()).toHaveLength(2))
  expect(search()).toHaveValue('')
})

test('chưa mở bán sự kiện nào thì không hiện bộ lọc', async () => {
  events = []
  await openHome()
  expect(screen.getByText('Chưa có sự kiện nào. Hãy quay lại sau.')).toBeInTheDocument()
  expect(screen.queryByRole('search')).toBeNull()
})
