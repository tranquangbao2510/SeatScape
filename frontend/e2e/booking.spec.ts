import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 1280, height: 720 } })

test('khách chọn sự kiện, chọn suất, chọn ghế và thấy tổng tiền', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('/')
  await page.getByRole('link', { name: 'Đêm Nhạc Sóng Ngầm' }).click()
  await page.getByRole('link', { name: /20:00/ }).first().click()
  await expect(page.getByRole('heading', { name: 'Đêm Nhạc Sóng Ngầm' })).toBeVisible()
  await expect(page.getByText(/Giá vé: 450\.000\s₫ đến 1\.800\.000\s₫/)).toBeVisible()

  await page.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  await page.getByRole('gridcell', { name: /^Sàn, hàng A, ghế 1,/ }).focus()
  await page.keyboard.press('Space')
  await page.getByRole('gridcell', { name: /^Tầng 2, hàng A, ghế 1,/ }).focus()
  await page.keyboard.press('Space')
  await expect(page.getByText(/Đang chọn 2 ghế: 2\.250\.000\s₫/)).toBeVisible()
  expect(errors).toEqual([])
})

test('tạo tài khoản, tải lại trang vẫn còn đăng nhập, rồi đăng xuất', async ({ page }) => {
  // Mỗi lần chạy một email, vì test này ghi vào database của app.
  const email = `e2e-${randomUUID()}@example.com`
  await page.goto('/')
  await page.getByRole('link', { name: 'Đăng nhập' }).click()
  await page.getByRole('link', { name: 'Tạo tài khoản' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mật khẩu').fill('mat-khau-thu')
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click()

  await page.getByRole('link', { name: 'Tài khoản' }).click()
  await page.reload()
  await expect(page.getByText(`Đang đăng nhập bằng ${email}.`)).toBeVisible()

  await page.goto('/admin')
  await expect(page.getByText('Tài khoản này không xem được trang này')).toBeVisible()
  expect((await page.request.get('/api/admin/orders')).status()).toBe(403)

  await page.goto('/account')
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible()
  expect((await page.request.get('/api/orders/me')).status()).toBe(401)
})
