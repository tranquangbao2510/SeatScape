import { expect, test } from '@playwright/test'

test('dựng phòng chiếu, xoay được và về lại góc ban đầu', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  // Gồm cả lỗi tải model ghế, vì khi đó trang vẫn chạy với ghế khối.
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/venues/cinema-01')
  await expect(page.getByText('150 ghế, 10 hàng từ A đến J')).toBeVisible()
  await expect(page.locator('canvas')).toBeVisible()

  // Chỉ chụp phần giữa, để chữ và nút nằm đè lên cảnh không ảnh hưởng tới phép so sánh.
  const takeScene = () =>
    page.screenshot({ clip: { x: 300, y: 120, width: 680, height: 480 }, scale: 'css' })
  // Khung hình đầu tiên cần chút thời gian để biên dịch shader.
  // Màn còn trống cũng đứng yên, nhưng ảnh một màu nền chỉ vài KB, có phòng thì hơn trăm KB.
  await expect.poll(async () => (await takeScene()).length).toBeGreaterThan(20_000)
  let initial = await takeScene()
  await expect(async () => {
    const next = await takeScene()
    const settled = next.equals(initial)
    initial = next
    expect(settled).toBe(true)
  }).toPass()

  await page.mouse.move(600, 400)
  await page.mouse.down()
  await page.mouse.move(800, 400, { steps: 5 })
  await page.mouse.up()
  // Bấm ngay khi phòng còn đang trôi theo quán tính.
  await page.getByRole('button', { name: 'Về góc ban đầu' }).click()
  await expect.poll(async () => (await takeScene()).equals(initial)).toBe(true)

  await page.mouse.move(600, 400)
  await page.mouse.wheel(0, -500)
  await expect.poll(async () => (await takeScene()).equals(initial)).toBe(false)
  expect(errors).toEqual([])
})

test.describe('điện thoại nhỏ', () => {
  test.use({ hasTouch: true, isMobile: true })

  for (const viewport of [
    { width: 320, height: 568 },
    { width: 360, height: 640 },
    { width: 740, height: 360 },
  ]) {
    test(`${viewport.width}x${viewport.height}: phòng chiếm chỗ lớn nhất, nút giữ ghế luôn thấy`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport)
      const events = (await (await page.request.get('/api/events')).json()) as { id: number }[]
      const event = await page.request.get(`/api/events/${events[0]!.id}`)
      const { sessions } = (await event.json()) as { sessions: { id: number }[] }
      await page.goto(`/sessions/${sessions.at(-1)!.id}`)
      await expect(page.locator('canvas')).toBeVisible()

      const scene = (await page.locator('.venue-scene').boundingBox())!
      const dock = (await page.locator('.venue-footer').boundingBox())!
      // Phòng nằm trọn trên thanh mua vé, không bị thanh này đè lên.
      expect(scene.y + scene.height).toBeLessThanOrEqual(dock.y + 1)
      expect(scene.height).toBeGreaterThan(viewport.height * 0.55)
      await expect(page.getByRole('button', { name: 'Đăng nhập để giữ ghế' })).toBeInViewport({
        ratio: 1,
      })
      const width = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(width).toBe(viewport.width)
    })
  }
})
