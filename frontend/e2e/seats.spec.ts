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

test('ngồi thử thì phóng to được, đổi ghế vẫn giữ mức đó, đứng dậy rồi ngồi lại thì như cũ', async ({
  page,
}) => {
  const layout = await openVenue(page)
  const sitAt = (code: string) => page.getByText(`Xem từ ${code}`, { exact: true }).click()
  for (const code of ['J8', 'E8']) {
    const { x, y } = pixelOf(findSeat(layout, code), layout)
    await page.mouse.click(x, y)
  }
  // Con trỏ nằm ngoài vùng chụp nhưng vẫn trên cảnh 3D.
  await page.mouse.move(1000, 300)
  await sitAt('E8')
  const nearSeat = await waitUntilStill(page)
  await sitAt('J8')
  const farSeat = await waitUntilStill(page)

  const buttons = page.getByRole('group', { name: 'Phóng to, thu nhỏ góc nhìn' })
  await buttons.getByRole('button', { name: 'Phóng to' }).click()
  const farZoomed = await waitUntilStill(page)
  expect(farZoomed.equals(farSeat)).toBe(false)
  await sitAt('E8')
  expect((await waitUntilStill(page)).equals(nearSeat)).toBe(false)
  await buttons.getByRole('button', { name: 'Thu nhỏ' }).click()
  await expect.poll(async () => (await takeScene(page)).equals(nearSeat)).toBe(true)

  await sitAt('J8')
  await page.mouse.move(1000, 300)
  await page.mouse.wheel(0, -240)
  await expect.poll(async () => (await takeScene(page)).equals(farSeat)).toBe(false)
  await page.keyboard.press('Escape')
  await expect(buttons).toBeHidden()
  await sitAt('J8')
  await expect.poll(async () => (await takeScene(page)).equals(farSeat)).toBe(true)
})

test('điện thoại dọc thu nhỏ thì thấy trọn màn chiếu, hai nút không đè lên gì', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 700 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  await page.goto('/venues/cinema-01')
  await page.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  await page.getByRole('gridcell', { name: /^Hàng A, ghế 8,/ }).focus()
  await page.keyboard.press('Space')
  await page.getByText('Xem từ A8', { exact: true }).click()
  await expect(page.locator('canvas')).toBeVisible()

  const box = (await page.locator('.venue-scene').boundingBox())!
  const [middleX, middleY] = [box.x + box.width / 2, box.y + box.height / 2]
  /** Sát mép trái, ngang phần bầu trời của hình trên màn chiếu: chỗ đó sáng, còn tường thì tối. */
  const brightnessAtEdge = async () => {
    const png = await page.screenshot({ clip: { x: 1, y: middleY + 30, width: 1, height: 1 } })
    return page.evaluate(
      async (bytes) => {
        const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]))
        const context = new OffscreenCanvas(1, 1).getContext('2d')!
        context.drawImage(bitmap, 0, 0)
        return Math.max(...context.getImageData(0, 0, 1, 1).data.slice(0, 3))
      },
      [...png],
    )
  }
  await expect.poll(brightnessAtEdge).toBeGreaterThan(180)

  // Chụm hai ngón lại, bằng sự kiện chạm thật của trình duyệt.
  const touch = await context.newCDPSession(page)
  const fingers = (gap: number) => [
    { x: middleX - gap / 2, y: middleY, id: 1 },
    { x: middleX + gap / 2, y: middleY, id: 2 },
  ]
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(300) })
  for (const gap of [240, 180, 120]) {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(gap) })
  }
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect.poll(brightnessAtEdge).toBeLessThan(110)

  const buttons = page.getByRole('group', { name: 'Phóng to, thu nhỏ góc nhìn' })
  for (const viewport of [
    { width: 360, height: 640 },
    { width: 667, height: 375 },
  ]) {
    await page.setViewportSize(viewport)
    await expect(async () => {
      const zoom = (await buttons.boundingBox())!
      expect(zoom.x + zoom.width).toBeLessThanOrEqual(viewport.width)
      for (const other of [
        page.locator('.site-bar'),
        page.getByRole('region', { name: 'Điểm ghế A8' }),
        page.locator('.venue-footer'),
      ]) {
        const it = (await other.boundingBox())!
        const isApart =
          zoom.x + zoom.width <= it.x ||
          it.x + it.width <= zoom.x ||
          zoom.y + zoom.height <= it.y ||
          it.y + it.height <= zoom.y
        expect(isApart).toBe(true)
      }
    }).toPass()
  }
  await context.close()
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
