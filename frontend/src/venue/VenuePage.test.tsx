import { fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { hasWebGL } from './hasWebGL'
import type VenueScene from './scene/VenueScene'
import { seatCode } from './seatSelection'
import { cinemaLayout, concertLayout } from './testLayout'
import { VenuePage } from './VenuePage'

vi.mock('./hasWebGL')
// jsdom không có WebGL. Hình 3D thật được kiểm tra ở e2e/venue.spec.ts.
vi.mock('./scene/VenueScene', () => ({
  default: ({ layout, viewedSeat, showsScores, onToggle }: ComponentProps<typeof VenueScene>) => (
    <>
      <p>cảnh 3D</p>
      <p>camera: {viewedSeat ? seatCode(viewedSeat) : 'toàn cảnh'}</p>
      <p>màu: {showsScores ? 'theo điểm' : 'thường'}</p>
      {layout.seats.map((seat) => (
        <button key={seat.id} onClick={() => onToggle(seat)}>
          {seatCode(seat)}
        </button>
      ))}
    </>
  ),
}))

async function openVenue(rows: number) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(cinemaLayout(rows))))
  render(<VenuePage code="test" />)
  await screen.findByText('cảnh 3D')
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  vi.mocked(hasWebGL).mockReturnValue(true)
})

test('hiện tên phòng, số ghế, số hàng và cảnh 3D', async () => {
  await openVenue(3)

  expect(screen.getByRole('heading', { name: 'Phòng thử' })).toBeInTheDocument()
  expect(screen.getByText('6 ghế, 3 hàng từ A đến C')).toBeInTheDocument()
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

test('chọn ghế, ngồi thử, rồi quay lại bằng nút hoặc phím Esc mà ghế vẫn được chọn', async () => {
  await openVenue(3)
  click('B2')
  expect(screen.getByText('camera: toàn cảnh')).toBeInTheDocument()

  click('Xem từ: Hàng B, ghế 2')
  expect(screen.getByText('camera: B2')).toBeInTheDocument()
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.getByText('camera: toàn cảnh')).toBeInTheDocument()

  click('Xem từ: Hàng B, ghế 2')
  click('Xem từ: Hàng B, ghế 2')
  expect(screen.getByText('camera: toàn cảnh')).toBeInTheDocument()

  click('Xem từ: Hàng B, ghế 2')
  click('Về toàn cảnh (Esc)')
  expect(screen.getByText('camera: toàn cảnh')).toBeInTheDocument()
  expect(screen.getByRole('list', { name: 'Ghế đang chọn' })).toBeInTheDocument()
})

test('bỏ chọn ghế đang ngồi thử thì quay lại toàn cảnh', async () => {
  await openVenue(3)
  click('A1')
  click('Xem từ: Hàng A, ghế 1')
  click('Bỏ chọn: Hàng A, ghế 1')

  expect(screen.getByText('camera: toàn cảnh')).toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'Ghế đang chọn' })).not.toBeInTheDocument()
})

test('chọn quá số ghế cho phép thì báo và giữ nguyên các ghế cũ', async () => {
  await openVenue(5)
  for (const code of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2', 'E1']) click(code)

  expect(screen.getByRole('status')).toHaveTextContent('Chỉ chọn được tối đa 8 ghế')
  expect(screen.getAllByRole('listitem')).toHaveLength(8)
  expect(screen.queryByRole('button', { name: 'Xem từ: Hàng E, ghế 1' })).not.toBeInTheDocument()
})

test('bảng điểm nói về ghế vừa chọn, khi ngồi thử thì nói về ghế đang ngồi', async () => {
  await openVenue(3)
  expect(screen.queryByRole('region')).not.toBeInTheDocument()

  click('A1')
  click('B2')
  expect(screen.getByRole('region', { name: 'Điểm ghế B2' })).toHaveTextContent(
    'Lý do: màn hình vừa tầm mắt, hơi lệch trái, ít bị che.',
  )
  expect(screen.getByRole('group')).toHaveAttribute('open')

  click('Xem từ: Hàng A, ghế 1')
  expect(screen.getByRole('region', { name: 'Điểm ghế A1' })).toBeInTheDocument()
  expect(screen.getByRole('group')).not.toHaveAttribute('open')
})

test('bật tô màu theo điểm thì có chú thích, ngồi vào ghế thì tạm tắt', async () => {
  await openVenue(3)
  expect(screen.getByText('màu: thường')).toBeInTheDocument()

  click('Tô màu theo điểm')
  expect(screen.getByText('màu: theo điểm')).toBeInTheDocument()
  expect(screen.getByRole('list', { name: 'Màu theo điểm ghế' })).toBeInTheDocument()

  click('A1')
  click('Xem từ: Hàng A, ghế 1')
  expect(screen.getByText('màu: thường')).toBeInTheDocument()
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.getByText('màu: theo điểm')).toBeInTheDocument()
})

test('phòng nhiều khu thì đếm ghế từng khu và gọi tên ghế kèm khu', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(concertLayout())))
  render(<VenuePage code="test" />)
  expect(await screen.findByText('4 ghế: Tầng 1 2, Tầng 2 2')).toBeInTheDocument()

  click('Tầng 2 A1')
  expect(screen.getByRole('button', { name: 'Xem từ: Tầng 2, hàng A, ghế 1' })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Điểm ghế Tầng 2 A1' })).toBeInTheDocument()
})
