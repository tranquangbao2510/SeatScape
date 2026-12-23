import { expect, test, type Page } from '@playwright/test'
import { PerspectiveCamera, Vector3 } from 'three'
import { OVERVIEW_FOV, overviewView } from '../src/venue/scene/overview'
import { roomSize } from '../src/venue/scene/roomSize'
import { seatCode } from '../src/venue/seatSelection'
import type { Seat, VenueLayout } from '../src/venue/venueLayout'

const VIEWPORT = { width: 1280, height: 720 }

// Bỏ đoạn bay để test nhanh và cho cùng kết quả mỗi lần.
test.use({ viewport: VIEWPORT, contextOptions: { reducedMotion: 'reduce' } })

async function openVenue(page: Page): Promise<VenueLayout> {
  const response = await page.request.get('/api/venues/cinema-01/layout')
  const layout = (await response.json()) as VenueLayout
  await page.goto('/')
  // Chỉ khi model ghế đã tải xong thì cảnh 3D mới hiện.
  await expect(page.locator('canvas')).toBeVisible()
  await waitUntilStill(page)
  return layout
}

/** Tự tính ghế nằm ở pixel nào khi đứng ở góc ban đầu, độc lập với phần nhận cú bấm của app. */
function pixelOf(seat: Seat, layout: VenueLayout) {
  const aspect = VIEWPORT.width / VIEWPORT.height
  const { position, target } = overviewView(roomSize(layout), aspect)
  const camera = new PerspectiveCamera(OVERVIEW_FOV, aspect)
  camera.position.copy(position)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  // Nửa trên của lưng ghế, chỗ không bị ghế nào che.
  const point = new Vector3(seat.x, seat.y + 0.95, seat.z + 0.25).project(camera)
  return {
    x: ((point.x + 1) / 2) * VIEWPORT.width,
    y: ((1 - point.y) / 2) * VIEWPORT.height,
  }
}

const takeScene = (page: Page) =>
  page.screenshot({ clip: { x: 300, y: 120, width: 680, height: 400 }, scale: 'css' })

async function waitUntilStill(page: Page): Promise<Buffer> {
  let last = await takeScene(page)
  await expect(async () => {
    const next = await takeScene(page)
    const isStill = next.equals(last)
    last = next
    expect(isStill).toBe(true)
  }).toPass()
  return last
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
    const panelBox = (await panel.boundingBox())!
    const footerBox = (await page.locator('.venue-footer').boundingBox())!
    expect(panelBox.height).toBeGreaterThan(45)
    expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(footerBox.y)
  }
})
