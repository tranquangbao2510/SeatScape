import { expect, test } from '@playwright/test'
import { loadEnv } from 'vite'

const env = loadEnv('development', '..', ['ADMIN_'])

test.use({ viewport: { width: 1280, height: 720 } })

test('ban tổ chức thêm một khu, khách đang xem suất đó thấy ngay, rồi trả lại như cũ', async ({
  page,
  browser,
}) => {
  test.skip(!env.ADMIN_EMAIL, 'Cần ADMIN_EMAIL và ADMIN_PASSWORD trong .env')
  const guest = await browser.newPage()
  await guest.goto('/')
  await guest.getByRole('link', { name: 'Đêm Gió Bến Sông' }).click()
  await guest.getByRole('link', { name: /19:30/ }).first().click()
  await guest.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  const seats = guest.getByRole('gridcell')
  await expect(seats.first()).toBeVisible()
  const before = await seats.count()

  await page.goto('/admin')
  await page.getByLabel('Email').fill(env.ADMIN_EMAIL!)
  await page.getByLabel('Mật khẩu').fill(env.ADMIN_PASSWORD!)
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
  await page.getByRole('link', { name: 'Sân Bến Gió' }).click()
  const save = page.getByRole('button', { name: 'Lưu sơ đồ' })
  await expect(page.getByText(/^Tổng cộng/)).toBeVisible()
  await expect(save).toBeDisabled()

  await page.getByRole('button', { name: 'Thêm khu' }).click()
  const zone = page.locator('.zone[open]')
  await zone.getByLabel('Tên khu').fill('Khu thử')
  await zone.getByLabel('Số hàng').fill('2')
  await zone.getByLabel('Ghế mỗi hàng').fill('10')
  await save.click()
  await expect(page.getByText(/^Đã lưu/)).toBeVisible()

  // Trang của khách tự hỏi lại vài giây một lần.
  await expect(guest.getByText(/Ban tổ chức vừa đổi sơ đồ/)).toBeVisible({ timeout: 15_000 })
  await expect(seats).toHaveCount(before + 20)
  await guest.close()

  await zone.getByRole('button', { name: 'Xoá khu này' }).click()
  await save.click()
  await expect(page.getByText(/^Đã lưu/)).toBeVisible()
  await expect(page.getByText(new RegExp(`${before.toLocaleString('vi-VN')} ghế`))).toBeVisible()
})
