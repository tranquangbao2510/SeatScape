import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { loadEnv } from 'vite'

const env = loadEnv('development', '..', ['ADMIN_'])
const PASSWORD = 'mat-khau-thu'

async function logIn(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mật khẩu').fill(password)
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
}

test('quản trị cấp quyền thì nhân viên soát được vé, không xem được gì khác, gỡ là mất ngay', async ({
  page: admin,
  browser,
}) => {
  test.skip(!env.ADMIN_EMAIL, 'Cần ADMIN_EMAIL và ADMIN_PASSWORD trong .env')
  const email = `nhan-vien-${randomUUID()}@example.com`
  const staff = await (await browser.newContext()).newPage()
  await staff.goto('/register')
  await staff.getByLabel('Email').fill(email)
  await staff.getByLabel('Mật khẩu').fill(PASSWORD)
  await staff.getByRole('button', { name: 'Tạo tài khoản' }).click()
  await expect(staff.getByRole('link', { name: 'Tài khoản', exact: true })).toBeVisible()

  await admin.goto('/admin/staff')
  await logIn(admin, env.ADMIN_EMAIL!, env.ADMIN_PASSWORD!)
  await admin.getByLabel('Email nhân viên đã tạo tài khoản').fill(email)
  await admin.getByRole('button', { name: 'Cấp quyền' }).click()
  await expect(admin.getByRole('status')).toContainText(`${email} soát vé được rồi`)

  await staff.goto('/account')
  await logIn(staff, email, PASSWORD)
  await staff.getByRole('link', { name: 'Soát vé' }).click()
  await staff.locator('.session-list a').first().click()
  await expect(staff.getByText(/^Đã vào/)).toBeVisible()

  for (const path of ['sessions', 'orders', 'stats', 'venues', 'staff']) {
    expect((await staff.request.get(`/api/admin/${path}`)).status(), path).toBe(403)
  }
  await staff.goto('/admin/stats')
  await expect(staff.getByText('Tài khoản này không xem được trang này')).toBeVisible()

  await staff.goBack()
  await expect(staff.getByLabel('Mã vé')).toBeVisible()
  await admin.getByRole('button', { name: `Gỡ quyền của ${email}` }).click()
  await expect(admin.getByRole('status')).toContainText('Đã gỡ quyền')
  await staff.getByLabel('Mã vé').fill(randomUUID())
  await staff.getByRole('button', { name: 'Kiểm tra' }).click()
  await logIn(staff, email, PASSWORD)
  await expect(staff.getByText('Tài khoản này không xem được trang này')).toBeVisible()
  await staff.context().close()
})
