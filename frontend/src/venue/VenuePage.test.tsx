import { act, fireEvent, screen, within } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { openPage } from '../openPage'
import { hasWebGL } from './hasWebGL'
import type VenueScene from './scene/VenueScene'
import { seatCode } from './seatSelection'
import { cinemaLayout, concertLayout } from './testLayout'

vi.mock('./hasWebGL')
// jsdom không có WebGL. Hình 3D thật được kiểm tra ở e2e/venue.spec.ts.
vi.mock('./scene/VenueScene', () => ({
  default: ({
    layout,
    selectedSeats,
    viewedSeat,
    comparedSeats,
    tintOf,
    onToggle,
  }: ComponentProps<typeof VenueScene>) => (
    <>
      <p>cảnh 3D</p>
      <p>
        camera:{' '}
        {comparedSeats?.map(seatCode).join(' và ') ??
          (viewedSeat ? seatCode(viewedSeat) : 'toàn cảnh')}
      </p>
      <p>đang chọn: {selectedSeats.map(seatCode).join(' ')}</p>
      <p>màu: {tintOf ? 'theo điểm' : 'thường'}</p>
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
  openPage('/venues/test')
  await screen.findByText('cảnh 3D')
}

/** Ghế trong sơ đồ 2D. */
const cell = (name: string) => screen.getByRole('gridcell', { name: `${name}, 89 điểm` })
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
  openPage('/venues/test')
  expect(await screen.findByText(/Không kết nối được tới máy chủ/)).toBeInTheDocument()

  backendIsUp = true
  fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }))

  expect(await screen.findByRole('heading', { name: 'Phòng thử' })).toBeInTheDocument()
})

test('trình duyệt không có WebGL thì chỉ có sơ đồ, vẫn chọn ghế được', async () => {
  vi.mocked(hasWebGL).mockReturnValue(false)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(cinemaLayout(3))))
  openPage('/venues/test')

  expect(await screen.findByText(/không vẽ được 3D/)).toBeInTheDocument()
  expect(screen.queryByText('cảnh 3D')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Phòng 3D' })).not.toBeInTheDocument()

  // Chuột thật bấm vào ghế thì ghế đó nhận focus trước.
  cell('Hàng B, ghế 2').focus()
  fireEvent.click(cell('Hàng B, ghế 2'))
  expect(screen.getByRole('list', { name: 'Ghế đang chọn' })).toHaveTextContent('B2')
  // Không có 3D thì không ngồi thử được.
  expect(screen.queryByRole('button', { name: /Xem từ/ })).not.toBeInTheDocument()

  const remove = screen.getByRole('button', { name: 'Bỏ chọn: Hàng B, ghế 2' })
  remove.focus()
  fireEvent.click(remove)
  expect(cell('Hàng B, ghế 2')).toHaveFocus()
})

test('chọn ở sơ đồ thì 3D thấy, chọn ở 3D thì sơ đồ thấy', async () => {
  await openVenue(3)
  click('B2')
  click('Sơ đồ 2D')
  expect(cell('Hàng B, ghế 2')).toHaveAttribute('aria-selected', 'true')
  // Tab vào sơ đồ là tới ghế vừa chọn.
  expect(cell('Hàng B, ghế 2')).toHaveAttribute('tabindex', '0')

  fireEvent.click(cell('Hàng A, ghế 1'))
  click('Phòng 3D')
  expect(screen.getByText('đang chọn: B2 A1')).toBeInTheDocument()
  expect(screen.queryByRole('grid')).not.toBeInTheDocument()
})

test('chọn ghế trong sơ đồ chỉ bằng bàn phím', async () => {
  await openVenue(3)
  click('Sơ đồ 2D')
  const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key })

  cell('Hàng A, ghế 1').focus()
  press('ArrowDown')
  press('ArrowRight')
  expect(cell('Hàng B, ghế 2')).toHaveFocus()
  expect(screen.getByRole('status')).toHaveTextContent('Hàng B, ghế 2: 89 điểm')
  // Chỉ một ghế nhận phím Tab, không phải bấm Tab qua từng ghế.
  expect(document.querySelectorAll('[role=gridcell][tabindex="0"]')).toHaveLength(1)

  press(' ')
  expect(cell('Hàng B, ghế 2')).toHaveAttribute('aria-selected', 'true')
  // Chuột nằm trên ghế khác thì dòng chữ vẫn phải nói về ghế mà bàn phím sắp chọn.
  fireEvent.pointerOver(cell('Hàng A, ghế 1'))
  press('End')
  expect(screen.getByRole('status')).toHaveTextContent('Hàng B, ghế 2: 89 điểm')
  press('Enter')
  expect(cell('Hàng B, ghế 2')).toHaveAttribute('aria-selected', 'false')
})

test('đủ ghế rồi mà chọn thêm trong sơ đồ thì trình đọc màn hình được báo', async () => {
  await openVenue(5)
  for (const code of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2']) click(code)
  click('Sơ đồ 2D')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()

  cell('Hàng E, ghế 1').focus()
  fireEvent.keyDown(cell('Hàng E, ghế 1'), { key: ' ' })
  expect(screen.getByRole('alert')).toHaveTextContent('Chỉ chọn được tối đa 8 ghế')
  expect(screen.getByRole('status')).toHaveTextContent('Chỉ chọn được tối đa 8 ghế')
})

test('ngồi thử từ sơ đồ rồi đứng dậy thì về lại sơ đồ', async () => {
  await openVenue(3)
  click('Sơ đồ 2D')
  fireEvent.click(cell('Hàng C, ghế 1'))
  click('Xem từ: Hàng C, ghế 1')
  expect(screen.getByText('camera: C1')).toBeInTheDocument()
  expect(screen.queryByRole('grid')).not.toBeInTheDocument()

  click('Về sơ đồ (Esc)')
  expect(screen.getByRole('grid')).toBeInTheDocument()
})

test('lần sau mở lại vẫn là sơ đồ và chưa tải 3D, tới lúc ngồi thử mới tải', async () => {
  localStorage.setItem('seatscape.viewMode', '2d')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(cinemaLayout(3))))
  openPage('/venues/test')
  expect(await screen.findByRole('grid')).toBeInTheDocument()
  expect(screen.queryByText('cảnh 3D')).not.toBeInTheDocument()

  fireEvent.click(cell('Hàng A, ghế 1'))
  click('Xem từ: Hàng A, ghế 1')
  expect(await screen.findByText('camera: A1')).toBeInTheDocument()
})

test('nút vừa bấm biến mất thì bàn phím đi tiếp từ nút gần đó', async () => {
  await openVenue(3)
  for (const code of ['A1', 'A2', 'B1']) click(code)
  const pressButton = (name: string) => {
    screen.getByRole('button', { name }).focus()
    click(name)
  }
  click('Xem từ: Hàng A, ghế 2')
  pressButton('Về toàn cảnh (Esc)')
  expect(screen.getByRole('button', { name: 'Xem từ: Hàng A, ghế 2' })).toHaveFocus()

  pressButton('Bỏ chọn: Hàng A, ghế 2')
  expect(screen.getByRole('button', { name: 'Bỏ chọn: Hàng B, ghế 1' })).toHaveFocus()
  pressButton('Bỏ chọn: Hàng B, ghế 1')
  expect(screen.getByRole('button', { name: 'Bỏ chọn: Hàng A, ghế 1' })).toHaveFocus()
  pressButton('Bỏ chọn: Hàng A, ghế 1')
  expect(screen.getByRole('button', { name: 'Sơ đồ 2D' })).toHaveFocus()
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

test('đang ngồi thử mà bấm nút lùi của trình duyệt thì đứng dậy, không rời trang', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(cinemaLayout(3))))
  const router = openPage('/venues/test')
  await screen.findByText('cảnh 3D')
  click('A1')
  click('B2')
  click('Xem từ: Hàng A, ghế 1')
  // Đổi qua ghế khác không thêm bước lùi nào.
  click('Xem từ: Hàng B, ghế 2')
  expect(screen.getByText('camera: B2')).toBeInTheDocument()

  await act(() => router.navigate(-1))
  expect(screen.getByText('camera: toàn cảnh')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/venues/test')
  expect(screen.getByText('đang chọn: A1 B2')).toBeInTheDocument()
})

test('bỏ chọn ghế đang ngồi thử thì quay lại toàn cảnh', async () => {
  await openVenue(3)
  click('A1')
  click('Xem từ: Hàng A, ghế 1')
  click('Bỏ chọn: Hàng A, ghế 1')

  expect(screen.getByText('camera: toàn cảnh')).toBeInTheDocument()
  expect(screen.queryByRole('list', { name: 'Ghế đang chọn' })).not.toBeInTheDocument()
})

test('so sánh hai ghế chọn sau cùng, đổi được ghế ở từng bên, Esc thì về toàn cảnh', async () => {
  await openVenue(3)
  click('A1')
  expect(screen.queryByRole('button', { name: 'So sánh góc nhìn' })).not.toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent('Chọn thêm một ghế bất kỳ rồi so sánh')
  click('B2')
  click('C1')
  const compare = screen.getByRole('button', { name: 'So sánh góc nhìn' })
  compare.focus()
  fireEvent.click(compare)
  expect(screen.getByText('camera: B2 và C1')).toBeInTheDocument()
  expect(compare).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('img', { name: /^Góc nhìn ghế Hàng B, ghế 2:/ })).toBeInTheDocument()
  // Bảng điểm một ghế nhường chỗ cho bảng so sánh.
  expect(screen.queryByRole('region', { name: /^Điểm ghế/ })).not.toBeInTheDocument()

  const left = screen.getByRole('combobox', { name: 'Ghế bên trái' })
  // Ghế đang ở bên kia thì không chọn được, so một ghế với chính nó là vô nghĩa.
  expect(within(left).getAllByRole('option')).toHaveLength(2)
  fireEvent.change(left, { target: { value: '1' } })
  expect(screen.getByText('camera: A1 và C1')).toBeInTheDocument()

  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.getByText('camera: toàn cảnh')).toBeInTheDocument()
  expect(compare).toHaveFocus()
  expect(screen.getByText('đang chọn: A1 B2 C1')).toBeInTheDocument()
})

test('đang ngồi ở ghế nào thì so ghế đó, bấm lùi một cái là thoát', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(cinemaLayout(3))))
  const router = openPage('/venues/test')
  await screen.findByText('cảnh 3D')
  for (const code of ['A1', 'B2', 'C1']) click(code)
  click('Xem từ: Hàng A, ghế 1')
  click('So sánh góc nhìn')
  expect(screen.getByText('camera: A1 và C1')).toBeInTheDocument()

  await act(() => router.navigate(-1))
  expect(screen.getByText('camera: toàn cảnh')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/venues/test')
})

test('đang so sánh mà bỏ một ghế thì thôi so sánh, còn lại ghế kia', async () => {
  await openVenue(3)
  click('A1')
  click('B2')
  click('So sánh góc nhìn')
  // Đúng hai ghế thì không có gì để đổi.
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument()

  click('Bỏ chọn: Hàng A, ghế 1')
  expect(screen.getByText('camera: toàn cảnh')).toBeInTheDocument()
  expect(screen.getByText('đang chọn: B2')).toBeInTheDocument()
})

test('đang ở trong bảng mà bấm lùi thì bàn phím về nút so sánh, không nhảy tới nút khác', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(cinemaLayout(3))))
  const router = openPage('/venues/test')
  await screen.findByText('cảnh 3D')
  for (const code of ['A1', 'B2', 'C1']) click(code)
  click('So sánh góc nhìn')
  screen.getByRole('combobox', { name: 'Ghế bên phải' }).focus()

  await act(() => router.navigate(-1))
  expect(screen.getByRole('button', { name: 'So sánh góc nhìn' })).toHaveFocus()
})

test('bấm tiến về cặp ghế đã bỏ thì tự lùi lại, không để thừa một bước', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(cinemaLayout(3))))
  const router = openPage('/venues/test')
  await screen.findByText('cảnh 3D')
  const before = router.state.location.key
  for (const code of ['A1', 'B2']) click(code)
  click('So sánh góc nhìn')
  click('Bỏ chọn: Hàng A, ghế 1')
  await vi.waitFor(() => expect(router.state.location.key).toBe(before))

  await act(() => router.navigate(1))
  await vi.waitFor(() => expect(router.state.location.key).toBe(before))
  expect(screen.getByText('camera: toàn cảnh')).toBeInTheDocument()
})

test('không có WebGL vẫn so sánh được bằng bảng số và chỗ ngồi trên sơ đồ', async () => {
  vi.mocked(hasWebGL).mockReturnValue(false)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(cinemaLayout(3))))
  openPage('/venues/test')
  await screen.findByRole('grid')
  fireEvent.click(cell('Hàng A, ghế 1'))
  fireEvent.click(cell('Hàng C, ghế 2'))
  click('So sánh góc nhìn')

  expect(screen.getByRole('img', { name: /^Vị trí ghế Hàng C, ghế 2:/ })).toBeInTheDocument()
  expect(screen.getByRole('table')).toHaveTextContent('cách 10,3 m')
  // Tên dòng nằm giữa hai cột, trình đọc màn hình vẫn phải biết ô bên trái thuộc dòng nào.
  const rowName = screen.getByRole('rowheader', { name: 'Khoảng cách' })
  for (const td of within(rowName.closest('tr')!).getAllByRole('cell')) {
    expect(td.getAttribute('headers')!.split(' ')).toContain(rowName.id)
  }
  expect(screen.queryByText('cảnh 3D')).not.toBeInTheDocument()
  click('Về sơ đồ (Esc)')
  expect(screen.getByRole('grid')).toBeInTheDocument()
})

test('chọn quá số ghế cho phép thì báo và giữ nguyên các ghế cũ', async () => {
  await openVenue(5)
  for (const code of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2', 'E1']) click(code)

  expect(screen.getByRole('status')).toHaveTextContent('Chỉ chọn được tối đa 8 ghế')
  expect(screen.getAllByRole('button', { name: /^Bỏ chọn/ })).toHaveLength(8)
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
  const details = () => screen.getByText('Chi tiết điểm').closest('details')
  expect(details()).toHaveAttribute('open')

  click('Xem từ: Hàng A, ghế 1')
  expect(screen.getByRole('region', { name: 'Điểm ghế A1' })).toBeInTheDocument()
  expect(details()).not.toHaveAttribute('open')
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
  openPage('/venues/test')
  expect(await screen.findByText('4 ghế: Tầng 1 2, Tầng 2 2')).toBeInTheDocument()

  click('Tầng 2 A1')
  expect(screen.getByRole('button', { name: 'Xem từ: Tầng 2, hàng A, ghế 1' })).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Điểm ghế Tầng 2 A1' })).toBeInTheDocument()
})
