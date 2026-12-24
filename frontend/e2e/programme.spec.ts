import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { loadEnv } from 'vite'

const env = loadEnv('development', '..', ['ADMIN_'])

test.use({ viewport: { width: 1280, height: 720 } })

/** Ngày xa hơn mọi suất mẫu, để không đụng phòng. Mỗi lần chạy một ngày khác nhau. */
const day = new Date(Date.now() + (60 + Math.floor(Math.random() * 250)) * 86_400_000)
  .toISOString()
  .slice(0, 10)

async function logIn(page: Page) {
  await page.goto('/admin')
  await page.getByLabel('Email').fill(env.ADMIN_EMAIL!)
  await page.getByLabel('Mật khẩu').fill(env.ADMIN_PASSWORD!)
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
}

test('tạo sự kiện, thêm suất, khách mua được ngay; đổi giá thì trang của khách tự đổi', async ({
  page,
  browser,
}) => {
  test.skip(!env.ADMIN_EMAIL, 'Cần ADMIN_EMAIL và ADMIN_PASSWORD trong .env')
  const title = `Phim thử ${randomUUID().slice(0, 8)}`
  await logIn(page)
  await page.getByRole('link', { name: 'Sự kiện và suất diễn' }).click()
  await page.getByRole('link', { name: 'Tạo sự kiện' }).click()
  await page.getByLabel('Tên sự kiện').fill(title)
  await page.getByLabel('Thời lượng (phút)').fill('90')
  await page.getByLabel('Giới thiệu').fill('Phim để chạy thử.')
  await page.getByRole('button', { name: 'Tạo sự kiện' }).click()
  await expect(page.getByText(/^Chưa có suất nào/)).toBeVisible()

  await page.getByRole('link', { name: 'Thêm suất' }).click()
  await page.getByLabel('Phòng').selectOption({ label: 'Rạp Sao Đêm, phòng 1 (150 ghế)' })
  await page.getByLabel('Từ ngày').fill(day)
  await page.getByLabel(/^Giờ diễn/).fill('9:00, 9:30')
  await page.getByLabel('Cả phòng (đồng)').fill('50000')
  await page.getByRole('button', { name: 'Thêm giá riêng cho vài hàng' }).click()
  await page.getByLabel('Từ hàng').selectOption('E')
  await page.getByLabel('Tới hàng').selectOption('H')
  await page.getByRole('spinbutton', { name: 'Giá riêng' }).fill('90000')
  await page.getByRole('button', { name: 'Thêm 2 suất' }).click()
  await expect(page.getByRole('alert')).toContainText('chồng giờ nhau')
  await page.getByLabel(/^Giờ diễn/).fill('9:00, 14:00')
  await page.getByRole('button', { name: 'Thêm 2 suất' }).click()
  await expect(page.getByRole('status')).toHaveText('Đã thêm 2 suất.')

  const guest = await browser.newPage()
  await guest.goto('/')
  await guest.getByRole('link', { name: title }).click()
  await guest.getByRole('link', { name: /09:00/ }).click()
  await guest.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  const seat = guest.getByRole('gridcell', { name: /^Hàng A, ghế 1,/ })
  await expect(seat).toHaveAccessibleName(/50\.000/)
  await expect(guest.getByRole('gridcell', { name: /^Hàng E, ghế 1,/ })).toHaveAccessibleName(
    /90\.000/,
  )

  await page.getByRole('link', { name: /09:00/ }).click()
  await page.getByLabel('Cả phòng (đồng)').fill('60000')
  await page.getByRole('button', { name: 'Lưu suất' }).click()
  await expect(page.getByRole('status')).toContainText('Đã lưu suất 09:00')
  await expect(guest.getByText(/Ban tổ chức vừa đổi/)).toBeVisible({ timeout: 15_000 })
  await expect(seat).toHaveAccessibleName(/60\.000/)
  await guest.close()

  // Dọn: chưa ai mua nên xoá được cả hai suất, sự kiện hết hiện ra với khách.
  for (const left of [1, 0]) {
    await page.getByRole('main').getByRole('link', { name: /00/ }).first().click()
    await page.getByRole('button', { name: 'Xoá suất này' }).click()
    await expect(page.getByRole('status')).toContainText('Đã xoá suất')
    await expect(page.getByRole('main').getByRole('link', { name: /00/ })).toHaveCount(left)
  }
})
