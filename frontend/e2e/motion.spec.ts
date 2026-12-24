import { expect, test, type Page } from '@playwright/test'

const running = (page: Page) => page.evaluate(() => document.getAnimations().length)
const settled = (page: Page) => expect.poll(() => running(page)).toBe(0)
const seatBox = (page: Page) => page.locator('.map-seat').first().boundingBox()

/** Đi qua các chỗ có chuyển động, trả về chỗ của ghế đầu tiên sau khi phóng to hai lần. */
async function walk(page: Page) {
  await page.goto('/venues/concert-01')
  await page.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  await settled(page)
  // Bấm lần hai khi lần đầu còn đang lướt.
  await page.getByRole('button', { name: 'Phóng to' }).click()
  await page.getByRole('button', { name: 'Phóng to' }).click()
  await settled(page)
  return seatBox(page)
}

test('phóng to sơ đồ thì lướt, và dừng đúng chỗ như khi không lướt', async ({ page }) => {
  const box = await walk(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await walk(page)).toEqual(box)
})

test('máy bật giảm chuyển động thì không có chuyển động nào', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    for (const name of ['animationstart', 'transitionrun']) {
      document.addEventListener(name, () => (document.documentElement.dataset.moved = name))
    }
  })
  await walk(page)
  await page.locator('.map-seat').nth(1000).click()
  await page.goto('/')
  await page.getByRole('button', { name: 'Tầng 2 F3' }).click()
  await expect(page.getByAltText(/Tầng 2/)).toBeVisible()
  await expect(page.locator('html')).not.toHaveAttribute('data-moved')
})

test.describe('điện thoại', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true })

  test('chọn nhiều ghế thì dải ghế tự trượt tới ghế vừa chọn', async ({ page }) => {
    await page.goto('/venues/cinema-01')
    await page.getByRole('button', { name: 'Sơ đồ 2D' }).click()
    for (const i of [72, 73, 74, 75]) {
      await page.locator('.map-seat').nth(i).focus()
      await page.keyboard.press(' ')
    }
    const chips = page.getByRole('list', { name: 'Ghế đang chọn' }).getByRole('listitem')
    await expect(chips).toHaveCount(4)
    // Trên Windows bề rộng chữ có số lẻ, thanh cuộn làm tròn nên cuộn hết cỡ vẫn thiếu nửa điểm ảnh.
    await expect(chips.last()).toBeInViewport({ ratio: 0.99 })
  })
})
