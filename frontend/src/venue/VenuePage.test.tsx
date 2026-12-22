import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { hasWebGL } from './hasWebGL'
import { cinemaLayout } from './testLayout'
import { VenuePage } from './VenuePage'

vi.mock('./hasWebGL')
// jsdom không có WebGL. Hình 3D thật được kiểm tra ở e2e/venue.spec.ts.
vi.mock('./scene/VenueScene', () => ({ default: () => <p>cảnh 3D</p> }))

beforeEach(() => {
  vi.mocked(hasWebGL).mockReturnValue(true)
})

test('hiện tên phòng, số ghế, số hàng và cảnh 3D', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(cinemaLayout(3))))
  render(<VenuePage code="test" />)

  expect(await screen.findByRole('heading', { name: 'Phòng thử' })).toBeInTheDocument()
  expect(screen.getByText('6 ghế, 3 hàng từ A đến C')).toBeInTheDocument()
  expect(await screen.findByText('cảnh 3D')).toBeInTheDocument()
})

test('tải lỗi thì báo, bấm tải lại thì hiện phòng', async () => {
  let backendIsUp = false
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      backendIsUp ? Response.json(cinemaLayout(3)) : new Response(null, { status: 502 }),
    ),
  )
  render(<VenuePage code="test" />)
  expect(await screen.findByText(/Không gọi được backend/)).toBeInTheDocument()

  backendIsUp = true
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }))

  expect(await screen.findByRole('heading', { name: 'Phòng thử' })).toBeInTheDocument()
})

test('trình duyệt không có WebGL thì báo thay vì vẽ', async () => {
  vi.mocked(hasWebGL).mockReturnValue(false)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(cinemaLayout(3))))
  render(<VenuePage code="test" />)

  expect(await screen.findByText(/không vẽ được 3D/)).toBeInTheDocument()
  expect(screen.queryByText('cảnh 3D')).not.toBeInTheDocument()
})
