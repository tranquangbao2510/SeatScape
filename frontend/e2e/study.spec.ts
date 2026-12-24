import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import type { Seat, VenueLayout } from '../src/venue/venueLayout'
import { pixelOf, VIEWPORT, waitUntilStill } from './scene'

test.use({ viewport: VIEWPORT, contextOptions: { reducedMotion: 'reduce' } })

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()

async function pickOnMap(page: Page, names: string[]) {
  for (const name of names) {
    await page.getByRole('gridcell', { name: new RegExp(`^${name},`) }).focus()
    await page.keyboard.press('Space')
  }
}

test('chạy thử trọn một bài: đúng cách xem, tính đúng, không đụng tới vé thật', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const calls: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (pathname.startsWith('/api/')) calls.push(`${request.method()} ${pathname}`)
  })
  await page.goto('/study')
  await press(page, 'Chạy thử')
  await expect(page.getByText('Chạy thử, không tính vào kết quả')).toBeVisible()
  await press(page, 'Có, tôi đồng ý')

  // Nhóm 1: 3D trước với đề A. Phòng dựng xong mới bấm được, và chưa bấm thì chưa thấy phòng.
  await expect(page.getByRole('heading', { name: 'Làm quen với phòng 3D' })).toBeVisible()
  await press(page, 'Bấm thử')
  await expect(page.getByRole('button', { name: 'Sơ đồ 2D' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Tư vấn ghế' })).toHaveCount(0)
  await press(page, 'Tôi quen rồi')

  await expect(page.locator('.study-prompt')).toHaveText(/hàng F, trong khu/)
  await expect(page.getByRole('button', { name: 'Bắt đầu', exact: true })).toBeEnabled()
  await expect(page.locator('.study-room')).toHaveCSS('opacity', '0')
  await press(page, 'Bắt đầu')
  await waitUntilStill(page)
  const layout = (await (
    await page.request.get('/api/venues/cinema-01/layout')
  ).json()) as VenueLayout
  const seatAt = (code: string): Seat =>
    layout.seats.find(({ row, number }) => `${row}${number}` === code)!
  for (const code of ['F7', 'F8']) {
    const { x, y } = pixelOf(seatAt(code), layout)
    await page.mouse.click(x, y)
  }
  await page.getByRole('button', { name: 'Xem từ: Hàng F, ghế 7' }).click()
  await expect(page.getByRole('button', { name: /Về toàn cảnh/ })).toBeVisible()
  // Bấm "Xong" ngay lúc đang ngồi thử.
  await press(page, 'Xong')
  await page.getByRole('radio', { name: '6' }).check()
  await press(page, 'Tiếp tục')

  // Việc 2 phải mở ra ở toàn cảnh. Không chọn ghế nào thì không cho xong.
  await expect(page.locator('.study-prompt')).toHaveText(/mỗi vé không quá 850 nghìn/)
  await press(page, 'Bắt đầu')
  await expect(page.getByRole('button', { name: /Về toàn cảnh/ })).toHaveCount(0)
  await expect(page.getByText('Chưa chọn ghế nào.')).toBeVisible()
  await press(page, 'Xong')
  await expect(page.getByRole('status')).toHaveText('Chọn đúng hai ghế rồi mới bấm nút này.')
  await waitUntilStill(page)
  const concert = (await (
    await page.request.get('/api/venues/concert-01/layout')
  ).json()) as VenueLayout
  const pair = concert.seats.filter(
    ({ section, row, number }) => section === 'Tầng 1' && row === 'C' && [40, 41].includes(number),
  )
  for (const seat of pair) {
    const { x, y } = pixelOf(seat, concert)
    await page.mouse.click(x, y)
  }
  await expect(page.getByRole('list', { name: 'Ghế đang chọn' }).getByRole('listitem')).toHaveCount(
    2,
  )
  await press(page, 'Xong')
  await page.getByRole('group', { name: 'Việc vừa rồi' }).getByRole('radio', { name: '5' }).check()
  await page.getByRole('group', { name: 'Bạn chắc' }).getByRole('radio', { name: '4' }).check()
  await press(page, 'Tiếp tục')

  // Lượt sau là 2D: không có đường nào sang 3D.
  await expect(page.getByRole('heading', { name: 'Làm quen với sơ đồ 2D' })).toBeVisible()
  await press(page, 'Bấm thử')
  await pickOnMap(page, ['Hàng A, ghế 1', 'Hàng A, ghế 2'])
  await expect(page.getByRole('button', { name: /Xem từ|So sánh|Phòng 3D/ })).toHaveCount(0)
  await expect(page.locator('canvas')).toHaveCount(0)
  await press(page, 'Tôi quen rồi')
  await press(page, 'Bắt đầu')
  // Bị lối đi cắt ngang nên không đạt, và người tham gia không được báo gì.
  await pickOnMap(page, ['Hàng C, ghế 11', 'Hàng C, ghế 12'])
  await press(page, 'Xong')
  await page.getByRole('radio', { name: '7' }).check()
  await press(page, 'Tiếp tục')
  await press(page, 'Bắt đầu')
  await pickOnMap(page, ['Sàn, hàng F, ghế 15', 'Sàn, hàng F, ghế 16'])
  await press(page, 'Xong')
  await page.getByRole('group', { name: 'Việc vừa rồi' }).getByRole('radio', { name: '7' }).check()
  await page.getByRole('group', { name: 'Bạn chắc' }).getByRole('radio', { name: '3' }).check()
  await press(page, 'Tiếp tục')
  await press(page, 'Phòng 3D')
  await page.getByRole('textbox').fill('điện thoại reo')
  await press(page, 'Lưu và về trang đầu')

  await expect(page.getByText('Đã xong 0 trên 24 người. Tiếp theo là P01.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tải số liệu', exact: true })).toHaveCount(0)
  const downloading = page.waitForEvent('download')
  await press(page, 'Tải số liệu chạy thử')
  const file = await downloading
  expect(file.suggestedFilename()).toBe('CHAY-THU-thoi-gian.csv')
  const lines = (await readFile(await file.path(), 'utf8')).trim().split('\r\n')
  expect(lines[0]).toMatch(/^CHAY_THU,ma_nguoi,nhom,luot,cach,de,viec,giay,dat,/)
  const rows = lines.slice(1).map((line) => line.replace(/(,\d+\.\d),/, ',<giây>,'))
  const size = '1280x720,"cinema-01 bản 1, concert-01 bản 1"'
  expect(rows).toEqual([
    `x,THU1,1,1,3D,A,1,<giây>,1,6,,3D,"F7, F8",điện thoại reo,1,${size}`,
    `x,THU1,1,1,3D,A,2,<giây>,1,5,4,,"Tầng 1 C40, Tầng 1 C41",,0,${size}`,
    `x,THU1,1,2,2D,B,1,<giây>,0,7,,,"C11, C12",,0,${size}`,
    `x,THU1,1,2,2D,B,2,<giây>,1,7,3,,"Sàn F15, Sàn F16",,0,${size}`,
  ])

  // Chỉ đọc sơ đồ phòng. Không hỏi suất nào, không gửi gì lên.
  const allowed = /^GET \/api\/(venues\/(cinema|concert)-01\/layout|auth\/me)$/
  expect(calls.filter((call) => !allowed.test(call))).toEqual([])
})
