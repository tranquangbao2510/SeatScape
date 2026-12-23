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
