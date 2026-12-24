import { expect, test, type Locator, type Page } from '@playwright/test'

test.use({ contextOptions: { reducedMotion: 'reduce' } })

async function compare(page: Page, names: string[]) {
  await page.goto('/venues/concert-01')
  await page.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  for (const name of names) {
    await page.getByRole('gridcell', { name: new RegExp(`^${name},`) }).focus()
    await page.keyboard.press('Space')
  }
  await page.getByRole('button', { name: 'So sánh' }).click()
}

/** Hình đang thấy trong khung, khi đã thôi đổi. */
async function pictureOf(view: Locator): Promise<Buffer> {
  let last = await view.screenshot()
  await expect(async () => {
    const next = await view.screenshot()
    const isStill = next.equals(last)
    last = next
    expect(isStill).toBe(true)
  }).toPass()
  return last
}

test('mỗi khung vẽ góc nhìn của một ghế, kéo bên nào thì chỉ bên đó quay', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await compare(page, ['Sàn, hàng C, ghế 15', 'Tầng 2, hàng F, ghế 3'])
  const near = page.getByRole('img', { name: /^Góc nhìn ghế Sàn, hàng C, ghế 15/ })
  const far = page.getByRole('img', { name: /^Góc nhìn ghế Tầng 2, hàng F, ghế 3/ })
  await expect(page.locator('canvas')).toBeVisible()
  // Khung trống chỉ có một màu nên ảnh rất nhẹ. Chờ tới khi cảnh thật sự hiện ra.
  for (const view of [near, far]) {
    await expect.poll(async () => (await view.screenshot()).length).toBeGreaterThan(20_000)
  }
  const [nearBefore, farBefore] = [await pictureOf(near), await pictureOf(far)]
  expect(nearBefore.equals(farBefore)).toBe(false)

  const box = (await near.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2, { steps: 4 })
  await page.mouse.up()
  expect((await pictureOf(near)).equals(nearBefore)).toBe(false)
  expect((await pictureOf(far)).equals(farBefore)).toBe(true)

  await page.keyboard.press('Escape')
  await expect(page.getByRole('grid')).toBeVisible()
  await page.getByRole('button', { name: 'Phòng 3D' }).click()
  // Cảnh toàn phòng lại vẽ kín trang chứ không kẹt trong khung cũ.
  await expect
    .poll(
      async () =>
        (await page.screenshot({ clip: { x: 320, y: 120, width: 640, height: 400 } })).length,
    )
    .toBeGreaterThan(50_000)
  expect(errors).toEqual([])
})

test('trên điện thoại dọc, ngang và cửa sổ nhỏ, hai hình và bảng đều nằm trong màn hình', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await compare(page, ['Sàn, hàng A, ghế 1', 'Tầng 1, hàng A, ghế 20', 'Tầng 2, hàng F, ghế 3'])
  const views = page.getByRole('img', { name: /^Góc nhìn ghế/ })
  const facts = page.getByRole('group', { name: 'Bảng so sánh' })
  for (const viewport of [
    { width: 360, height: 640 },
    { width: 667, height: 375 },
    { width: 720, height: 620 },
  ]) {
    await page.setViewportSize(viewport)
    await expect(async () => {
      const footer = (await page.locator('.venue-footer').boundingBox())!
      expect(footer.y + footer.height).toBeLessThanOrEqual(viewport.height)
      for (const part of [views.first(), views.last(), facts]) {
        const box = (await part.boundingBox())!
        expect(box.width).toBeGreaterThan(130)
        expect(box.height).toBeGreaterThan(130)
        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
        expect(box.y + box.height).toBeLessThanOrEqual(footer.y)
      }
    }).toPass()
  }
  await page.getByRole('combobox', { name: 'Ghế bên trái' }).selectOption('Sàn A1')
  await expect(views.first()).toHaveAccessibleName(/^Góc nhìn ghế Sàn, hàng A, ghế 1:/)
})
