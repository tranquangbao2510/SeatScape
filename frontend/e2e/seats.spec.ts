import { expect, test, type Page } from '@playwright/test'
import { seatCode } from '../src/venue/seatSelection'
import type { Seat, VenueLayout } from '../src/venue/venueLayout'
import { pixelOf, takeScene, VIEWPORT, waitUntilStill } from './scene'

// Bỏ đoạn bay để test nhanh và cho cùng kết quả mỗi lần.
test.use({ viewport: VIEWPORT, contextOptions: { reducedMotion: 'reduce' } })

async function openVenue(page: Page): Promise<VenueLayout> {
  const response = await page.request.get('/api/venues/cinema-01/layout')
  const layout = (await response.json()) as VenueLayout
  await page.goto('/venues/cinema-01')
  // Chỉ khi model ghế đã tải xong thì cảnh 3D mới hiện.
  await expect(page.locator('canvas')).toBeVisible()
  await waitUntilStill(page)
  return layout
}

function findSeat(layout: VenueLayout, code: string): Seat {
  const seat = layout.seats.find((s) => seatCode(s) === code)
  if (!seat) throw new Error(`Không có ghế ${code}`)
  return seat
}

test('rê chuột vào ghế nào hiện đúng tên ghế đó, đủ mọi ghế trong phòng', async ({ page }) => {
  test.slow()
  const layout = await openVenue(page)
  for (const seat of layout.seats) {
    const { x, y } = pixelOf(seat, layout)
    await page.mouse.move(x, y)
    await expect(page.getByRole('status')).toHaveText(
      `Hàng ${seat.row}, ghế ${seat.number}: ${seat.view.score} điểm`,
    )
  }
})

test('bấm để chọn, bấm lại để bỏ, kéo chuột trên ghế thì không chọn', async ({ page }) => {
  const layout = await openVenue(page)
  const chosen = page.getByRole('list', { name: 'Ghế đang chọn' }).getByRole('listitem')

  const corners = ['A1', 'A15', 'J1', 'J15', 'E8']
  for (const code of corners) {
    const { x, y } = pixelOf(findSeat(layout, code), layout)
    await page.mouse.click(x, y)
  }
  await expect(chosen).toHaveText(corners.map((code) => `Xem từ ${code}×`))

  const e8 = pixelOf(findSeat(layout, 'E8'), layout)
  await page.mouse.click(e8.x, e8.y)
  await expect(chosen).toHaveCount(4)

  await page.mouse.down()
  await page.mouse.move(e8.x + 60, e8.y, { steps: 4 })
  await page.mouse.move(e8.x, e8.y, { steps: 4 })
  await page.mouse.up()
  await expect(chosen).toHaveCount(4)
})

test('bấm sát mép ghế ở toạ độ lẻ như màn hình phóng 125% vẫn ăn', async ({ page }) => {
  const layout = await openVenue(page)
  const status = page.getByRole('status')
  const isOnSeat = async (seat: Seat, x: number, y: number) => {
    await page.mouse.move(x, y)
    // Tên ghế đổi trễ vài khung hình so với con trỏ.
    await page.waitForTimeout(150)
    return (await status.textContent())?.startsWith(`Hàng ${seat.row}, ghế ${seat.number}:`)
  }
  // Tìm mép trái nào mà toạ độ chẵn còn ở ngoài ghế, thêm 0,4 thì đã vào trong ghế.
  for (const seat of layout.seats.filter(({ row }) => row === 'E')) {
    const { x: middle, y } = pixelOf(seat, layout)
    let outside = Math.floor(middle)
    while (await isOnSeat(seat, outside, y)) outside--
    if (!(await isOnSeat(seat, outside + 0.4, y))) continue

    await page.mouse.down()
    await page.mouse.up()
    await expect(page.getByText(`Xem từ ${seatCode(seat)}`, { exact: true })).toBeVisible()
    return
  }
  throw new Error('Không tìm được mép ghế nào nằm giữa hai toạ độ chẵn')
})

test('ngồi ở ghế khác nhau thấy khác nhau, nhìn quanh được, Esc và nút đều quay lại', async ({
  page,
}) => {
  const layout = await openVenue(page)
  const codes = ['A8', 'J8', 'E1', 'E15']
  for (const code of codes) {
    const { x, y } = pixelOf(findSeat(layout, code), layout)
    await page.mouse.click(x, y)
  }
  await page.mouse.move(5, 300)
  const overview = await waitUntilStill(page)

  const views: Buffer[] = []
  for (const code of codes) {
    await page.getByText(`Xem từ ${code}`, { exact: true }).click()
    await expect(page.getByRole('status')).toContainText(`Hàng ${code[0]}, ghế ${code.slice(1)}.`)
    views.push(await waitUntilStill(page))
  }
  const different = new Set([overview, ...views].map((view) => view.toString('base64')))
  expect(different.size).toBe(codes.length + 1)

  await page.mouse.move(640, 300)
  await page.mouse.down()
  await page.mouse.move(840, 300, { steps: 4 })
  await page.mouse.up()
  expect((await waitUntilStill(page)).equals(views.at(-1)!)).toBe(false)

  await page.mouse.move(5, 300)
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await takeScene(page)).equals(overview)).toBe(true)

  await page.getByText('Xem từ A8', { exact: true }).click()
  await page.getByRole('button', { name: 'Về toàn cảnh (Esc)' }).click()
  await page.mouse.move(5, 300)
  await expect.poll(async () => (await takeScene(page)).equals(overview)).toBe(true)
})

test('phóng to về phía ghế ở góc phòng rồi vẫn bấm trúng ghế đó', async ({ page }) => {
  const layout = await openVenue(page)
  const { x, y } = pixelOf(findSeat(layout, 'A1'), layout)
  await page.mouse.move(x, y)
  const status = page.getByRole('status')
  await expect(status).toContainText('Hàng A, ghế 1:')
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -200)
  await waitUntilStill(page)
  // Phóng về phía con trỏ nên ghế dưới con trỏ vẫn là ghế cũ.
  await page.mouse.click(x, y)
  await expect(page.getByText('Xem từ A1', { exact: true })).toBeVisible()
})

test('tô màu theo điểm đổi màu cả phòng, tắt đi thì trở lại như cũ', async ({ page }) => {
  await openVenue(page)
  const button = page.getByRole('button', { name: 'Tô màu theo điểm' })
  await page.mouse.move(5, 300)
  const normal = await waitUntilStill(page)

  await button.click()
  await expect(page.getByRole('list', { name: 'Màu theo điểm ghế' })).toBeVisible()
  await expect.poll(async () => (await takeScene(page)).equals(normal)).toBe(false)

  await button.click()
  await expect.poll(async () => (await takeScene(page)).equals(normal)).toBe(true)
})

test('chọn ghế thì hiện điểm và lý do lấy từ backend', async ({ page }) => {
  const layout = await openVenue(page)
  const seat = findSeat(layout, 'A1')
  const { x, y } = pixelOf(seat, layout)
  await page.mouse.click(x, y)

  const panel = page.getByRole('region', { name: 'Điểm ghế A1' })
  await expect(panel).toContainText(`${seat.view.score} điểm`)
  await expect(panel).toContainText('lệch trái nhiều')
  await expect(panel).toContainText('không có ai phía trước')
})

test('mở bảng điểm trên điện thoại dọc và ngang thì không đè lên các nút', async ({ page }) => {
  const layout = await openVenue(page)
  await page.getByRole('button', { name: 'Tô màu theo điểm' }).click()
  const { x, y } = pixelOf(findSeat(layout, 'E8'), layout)
  await page.mouse.click(x, y)
  const panel = page.getByRole('region', { name: 'Điểm ghế E8' })
  await expect(panel.getByRole('table')).toBeVisible()

  for (const viewport of [
    { width: 360, height: 640 },
    { width: 667, height: 375 },
  ]) {
    await page.setViewportSize(viewport)
    // Máy chậm có thể chưa kịp xếp lại trang ngay sau khi đổi cỡ.
    await expect(async () => {
      const panelBox = (await panel.boundingBox())!
      const footerBox = (await page.locator('.venue-footer').boundingBox())!
      const legendBox = (await page.getByRole('list', { name: 'Màu theo điểm ghế' }).boundingBox())!
      expect(panelBox.height).toBeGreaterThan(45)
      expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(footerBox.y)
      // Thanh mua vé không bị đẩy ra khỏi màn hình, và chú thích màu không bị ép mất.
      expect(footerBox.y + footerBox.height).toBeLessThanOrEqual(viewport.height)
      expect(legendBox.height).toBeGreaterThan(15)
    }).toPass()
  }
})
