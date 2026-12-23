/// <reference lib="dom" />
import { expect, test, type Locator, type Page } from '@playwright/test'
import { seatCode, seatName } from '../src/venue/seatSelection'
import type { VenueLayout } from '../src/venue/venueLayout'
import { VIEWPORT, waitUntilStill } from './scene'

test.use({ viewport: VIEWPORT, contextOptions: { reducedMotion: 'reduce' } })

async function openMap(page: Page, code: string): Promise<VenueLayout> {
  const response = await page.request.get(`/api/venues/${code}/layout`)
  const layout = (await response.json()) as VenueLayout
  await page.goto(`/venues/${code}`)
  await page.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  await expect(page.getByRole('grid')).toBeVisible()
  return layout
}

const seatIn = (page: Page, layout: VenueLayout, code: string) => {
  const seat = layout.seats.find((s) => seatCode(s) === code)!
  return page.locator(`[data-seat="${seat.id}"]`)
}
const centerOf = async (seat: Locator) => {
  const box = (await seat.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
const chosen = (page: Page) =>
  page.getByRole('list', { name: 'Ghế đang chọn' }).getByRole('listitem')

/** Ghế nào nằm trên cùng ngay tâm của từng ghế, theo chính trình duyệt. */
const hiddenSeats = (page: Page) =>
  page.locator('.map-seat').evaluateAll((seats) =>
    seats
      .filter((seat) => {
        const { left, top, width, height } = seat.getBoundingClientRect()
        const hit = document.elementFromPoint(left + width / 2, top + height / 2)
        return hit?.closest('.map-seat') !== seat
      })
      .map((seat) => seat.getAttribute('aria-label')),
  )

for (const code of ['cinema-01', 'concert-01']) {
  test(`sơ đồ ${code} có đủ ghế, ghế nào cũng bấm trúng được`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    const layout = await openMap(page, code)
    await expect(page.locator('.map-seat')).toHaveCount(layout.seats.length)
    expect(await hiddenSeats(page)).toEqual([])
    expect(errors).toEqual([])
  })
}

test('chọn bốn hàng cuối tầng 1, chỗ bị tầng 2 che trong cảnh 3D, rồi 3D cũng thấy', async ({
  page,
}) => {
  const layout = await openMap(page, 'concert-01')
  const codes = ['E', 'F', 'G', 'H'].map((row) => `Tầng 1 ${row}40`)
  for (const code of codes) await seatIn(page, layout, code).click()
  await expect(chosen(page)).toHaveText(codes.map((code) => `Xem từ ${code}×`))

  await page.getByRole('button', { name: 'Phòng 3D' }).click()
  await expect(page.locator('.seat-marker')).toHaveText(codes)
  await expect(page.locator('.seat-marker').first()).toBeVisible()
})

test('mở thẳng bằng sơ đồ, chọn ghế rồi mới mở 3D thì nhãn ghế vẫn hiện', async ({ page }) => {
  await openMap(page, 'cinema-01')
  await page.reload()
  await expect(page.getByRole('grid')).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  await page.getByRole('gridcell', { name: /^Hàng C, ghế 5,/ }).click()
  await page.getByRole('button', { name: 'Phòng 3D' }).click()
  await expect(page.locator('.seat-marker')).toHaveText(['C5'])
  await expect(page.locator('.seat-marker')).toBeVisible()
})

test('phóng to ở góc phòng thì ghế ở góc vẫn nằm dưới con trỏ', async ({ page }) => {
  const layout = await openMap(page, 'cinema-01')
  for (const code of ['A1', 'J15']) {
    const seat = seatIn(page, layout, code)
    const before = await centerOf(seat)
    const { width } = (await seat.boundingBox())!
    await page.mouse.move(before.x, before.y)
    await page.mouse.wheel(0, -200)
    await expect.poll(async () => (await seat.boundingBox())!.width).toBeGreaterThan(width * 1.3)
    const after = await centerOf(seat)
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(3)
    await page.mouse.wheel(0, 2000)
    await expect.poll(async () => (await seat.boundingBox())!.width).toBeCloseTo(width, 1)
  }
})

test('mở sơ đồ trên cửa sổ thấp rồi quay lại thì 3D vẫn ở góc đang xem', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 400 })
  await page.goto('/venues/cinema-01')
  await expect(page.locator('canvas')).toBeVisible()
  const takeCanvas = () =>
    page.screenshot({ clip: { x: 100, y: 110, width: 280, height: 100 }, scale: 'css' })
  await waitUntilStill(page)
  await page.mouse.move(240, 160)
  await page.mouse.wheel(0, -600)
  await waitUntilStill(page)
  await page.mouse.move(5, 200)
  const zoomed = await takeCanvas()
  await page.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  await expect(page.getByRole('grid')).toBeVisible()
  await waitUntilStill(page)
  await page.getByRole('button', { name: 'Phòng 3D' }).click()
  await page.mouse.move(5, 200)
  await expect.poll(async () => (await takeCanvas()).equals(zoomed)).toBe(true)
})

test('chọn ghế, rê chuột thì sơ đồ không xê dịch', async ({ page }) => {
  const layout = await openMap(page, 'concert-01')
  for (const width of [1280, 1110, 1000, 760]) {
    await page.setViewportSize({ width, height: 720 })
    await page.mouse.move(5, 300)
    const seat = seatIn(page, layout, 'Sàn J15')
    await waitUntilStill(page)
    const before = await seat.boundingBox()
    await seat.click()
    await expect(chosen(page)).toHaveCount(1)
    expect(await seat.boundingBox()).toEqual(before)
    await seat.click()
    await expect(chosen(page)).toHaveCount(0)
  }
})

test('chỉ dùng bàn phím: mở sơ đồ, chọn ghế, ngồi thử, đứng dậy, bỏ ghế', async ({ page }) => {
  const layout = await openMap(page, 'concert-01')
  const focused = page.locator(':focus')
  const tabTo = async (name: string | RegExp) => {
    const target = page.getByRole('button', { name })
    for (let i = 0; i < 12; i++) {
      if (await target.evaluate((element) => element === document.activeElement)) return
      await page.keyboard.press('Tab')
    }
    await expect(target).toBeFocused()
  }

  await page.keyboard.press('Shift+Tab')
  while (!(await focused.evaluate((element) => element.matches('.map-seat')))) {
    await page.keyboard.press('Shift+Tab')
  }
  for (const key of ['ArrowDown', 'ArrowDown', 'End', 'ArrowLeft', 'Space']) {
    await page.keyboard.press(key)
  }
  await expect(seatIn(page, layout, 'Sàn C29')).toBeFocused()
  await expect(chosen(page)).toHaveText(['Xem từ Sàn C29×'])

  await tabTo('Xem từ: Sàn, hàng C, ghế 29')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toContainText('Kéo để nhìn quanh.')
  await waitUntilStill(page)
  await tabTo('Về sơ đồ (Esc)')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('grid')).toBeVisible()
  await expect(focused).toHaveAccessibleName('Xem từ: Sàn, hàng C, ghế 29')

  await tabTo('Bỏ chọn: Sàn, hàng C, ghế 29')
  await page.keyboard.press('Enter')
  await expect(chosen(page)).toHaveCount(0)
  await expect(seatIn(page, layout, 'Sàn C29')).toBeFocused()
})

test('phóng to giữ yên chỗ dưới con trỏ, kéo để dời mà không chọn nhầm, phím mũi tên cuộn theo', async ({
  page,
}) => {
  const layout = await openMap(page, 'concert-01')
  const seat = seatIn(page, layout, 'Tầng 2 F1')
  const before = await centerOf(seatIn(page, layout, 'Sàn J15'))
  await page.mouse.move(before.x, before.y)
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -200)
  await expect
    .poll(async () => (await seatIn(page, layout, 'Sàn J15').boundingBox())!.width)
    .toBeGreaterThan(30)
  // Chuột báo toạ độ tròn pixel nên tâm ghế có thể lệch vài pixel, nhưng con trỏ vẫn trên ghế đó.
  const zoomedIn = await centerOf(seatIn(page, layout, 'Sàn J15'))
  expect(Math.hypot(zoomedIn.x - before.x, zoomedIn.y - before.y)).toBeLessThan(8)

  await page.mouse.down()
  await page.mouse.move(before.x + 100, before.y + 50, { steps: 5 })
  await page.mouse.up()
  const moved = await centerOf(seatIn(page, layout, 'Sàn J15'))
  expect(moved.x - zoomedIn.x).toBeCloseTo(100, -1)
  expect(moved.y - zoomedIn.y).toBeCloseTo(50, -1)
  await expect(chosen(page)).toHaveCount(0)

  await expect(seat).not.toBeInViewport()
  await seatIn(page, layout, 'Sàn J15').focus()
  await page.keyboard.press('Control+End')
  await page.keyboard.press('Home')
  await expect(seat).toBeFocused()
  await expect(seat).toBeInViewport({ ratio: 1 })

  // Ngồi thử rồi về thì vẫn đang phóng to ở chỗ cũ.
  await page.keyboard.press('Space')
  const zoomed = await centerOf(seat)
  await page.getByText('Xem từ Tầng 2 F1', { exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Kéo để nhìn quanh.')
  await page.keyboard.press('Escape')
  const back = await centerOf(seat)
  expect(Math.hypot(back.x - zoomed.x, back.y - zoomed.y)).toBeLessThan(3)
})

test.describe('trên điện thoại', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true })

  test('ghế còn nhỏ thì chạm lần đầu chỉ phóng to, chạm lần nữa mới chọn', async ({ page }) => {
    const layout = await openMap(page, 'concert-01')
    const seat = layout.seats.find((s) => seatCode(s) === 'Sàn H20')!
    const target = seatIn(page, layout, 'Sàn H20')
    const finger = await centerOf(target)
    await target.tap()
    await expect.poll(async () => (await target.boundingBox())!.width).toBeGreaterThan(12)
    await expect(chosen(page)).toHaveCount(0)
    // Ghế vừa chạm vẫn nằm dưới ngón tay.
    const zoomed = await centerOf(target)
    expect(Math.hypot(zoomed.x - finger.x, zoomed.y - finger.y)).toBeLessThan(4)

    await target.tap()
    await expect(chosen(page)).toHaveText(['Xem từ Sàn H20×'])
    await expect(page.getByRole('status')).toContainText(seatName(seat))
    // Rời ghế để bấm nút khác thì nút đó không được chạy đi chỗ khác giữa chừng.
    const button = page.getByRole('button', { name: 'Tô màu theo điểm' })
    await seatIn(page, layout, 'Sàn H20').focus()
    await button.scrollIntoViewIfNeeded()
    const before = await button.boundingBox()
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('list', { name: 'Màu theo điểm ghế' }).waitFor()
    await button.click()
    expect(await button.boundingBox()).toEqual(before)
    // Trang không được rộng hơn màn hình.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
})
