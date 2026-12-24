import { readFile } from 'node:fs/promises'
import { devices, expect, test, type Page } from '@playwright/test'
import { loadEnv } from 'vite'

const env = loadEnv('development', '..', ['ADMIN_'])

async function logIn(page: Page) {
  await page.getByLabel('Email').fill(env.ADMIN_EMAIL!)
  await page.getByLabel('Mật khẩu').fill(env.ADMIN_PASSWORD!)
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
}

test('quản trị xem thống kê, lọc theo sự kiện, bấm lùi là bỏ lọc', async ({ page }) => {
  test.skip(!env.ADMIN_EMAIL, 'Cần ADMIN_EMAIL và ADMIN_PASSWORD trong .env')
  await page.goto('/admin')
  await logIn(page)
  await page.getByRole('link', { name: 'Thống kê bán vé' }).click()

  const sections = page.getByRole('region', { name: 'Khu bán chạy' })
  await expect(sections.getByRole('rowheader', { name: /^Sàn/ })).toBeVisible()
  await expect(sections.getByRole('rowheader', { name: /^Cả phòng/ })).toBeVisible()

  await page.getByRole('link', { name: 'Đêm Nhạc Sóng Ngầm' }).click()
  await expect(page.getByRole('heading', { name: 'Từng suất diễn' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Sự kiện' })).toHaveValue(/\d+/)
  await expect(sections.getByRole('rowheader')).toHaveCount(3)

  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Tải Excel' }).click()
  const file = await downloading
  expect(file.suggestedFilename()).toMatch(/^seatscape-thong-ke-.*\.xlsx$/)
  // File .xlsx là một file zip, luôn mở đầu bằng hai chữ này. Nội dung thì đã có test ở backend.
  expect((await readFile(await file.path())).subarray(0, 2).toString()).toBe('PK')

  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Từng sự kiện' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Sự kiện' })).toHaveValue('')
})

test('trên điện thoại, chạm một cột của biểu đồ thì số của ngày đó ở lại để đọc', async ({
  browser,
}) => {
  test.skip(!env.ADMIN_EMAIL, 'Cần ADMIN_EMAIL và ADMIN_PASSWORD trong .env')
  // Chỉ lấy phần điện thoại, còn trình duyệt vẫn là cái đang chạy.
  const { viewport, hasTouch, isMobile } = devices['Pixel 7']
  const page = await browser.newPage({ viewport, hasTouch, isMobile })
  // Có ít nhất một ngày bán được vé thì mới có biểu đồ.
  await page.route('**/api/admin/stats?*', async (route) => {
    const response = await route.fetch()
    const stats = await response.json()
    stats.days.at(-1).revenue = 660_000
    await route.fulfill({ response, json: stats })
  })
  await page.goto('/admin/stats')
  await logIn(page)
  const readout = page.locator('.day-readout')
  await expect(readout).toContainText('Cao nhất')
  await page.locator('.day-slot').nth(20).tap()
  // Trước đây số chỉ hiện lúc ngón tay còn chạm, nên phải chờ nhấc tay xong rồi mới xem.
  await page.waitForTimeout(500)
  expect(await readout.textContent()).not.toContain('Cao nhất')
  await page.close()
})
