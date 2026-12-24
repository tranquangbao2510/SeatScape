import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { loadEnv } from 'vite'

const env = loadEnv('development', '..', ['ADMIN_'])
const PASSWORD = 'mat-khau-thu'

/** Giữ một ghế còn trống ở suất cuối của phim này rồi sang trang trả tiền. */
async function holdOneSeat(page: Page) {
  await page.goto('/')
  await page.getByRole('link', { name: 'Trạm Cuối Trên Mây' }).click()
  await page.getByRole('link', { name: /Từ/ }).last().click()
  await page.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  await page.getByRole('gridcell', { disabled: false }).first().click()
  await page.getByRole('button', { name: 'Giữ ghế' }).click()
  await page.getByRole('button', { name: 'Thanh toán' }).click()
  await expect(page.getByRole('heading', { name: 'Thanh toán' })).toBeVisible()
}

async function enterCode(page: Page, code: string) {
  await page.getByLabel('Mã giảm giá').fill(code)
  await page.getByRole('button', { name: 'Áp dụng' }).click()
}

test('quản trị tạo mã một lượt: người đầu được giảm, người sau được báo hết lượt', async ({
  page: admin,
  browser,
}) => {
  test.skip(!env.ADMIN_EMAIL, 'Cần ADMIN_EMAIL và ADMIN_PASSWORD trong .env')
  const code = `E2E${randomUUID().slice(0, 8).toUpperCase()}`
  await admin.goto('/admin/discounts')
  await admin.getByLabel('Email').fill(env.ADMIN_EMAIL!)
  await admin.getByLabel('Mật khẩu').fill(env.ADMIN_PASSWORD!)
  await admin.getByRole('button', { name: 'Đăng nhập' }).click()
  await admin.getByLabel(/^Mã,/).fill(code.toLowerCase())
  await admin.getByLabel('Giảm bao nhiêu phần trăm').fill('50')
  await admin.getByLabel('Dùng tới hết ngày').fill('2099-12-31')
  await admin.getByLabel('Số lượt').fill('1')
  await admin.getByRole('button', { name: 'Tạo mã' }).click()
  await expect(admin.getByRole('status')).toHaveText(`Đã tạo mã ${code}.`)

  const buyers: Page[] = []
  for (let i = 0; i < 2; i++) {
    const page = await (await browser.newContext()).newPage()
    await page.goto('/register')
    await page.getByLabel('Email').fill(`e2e-${randomUUID()}@example.com`)
    await page.getByLabel('Mật khẩu').fill(PASSWORD)
    await page.getByRole('button', { name: 'Tạo tài khoản' }).click()
    await expect(page.getByRole('link', { name: 'Tài khoản', exact: true })).toBeVisible()
    await holdOneSeat(page)
    buyers.push(page)
  }
  const [an, binh] = buyers as [Page, Page]

  await enterCode(an, 'KHONGCOMANAY')
  await expect(an.getByText(/^Không có mã này/)).toBeVisible()
  // Cả hai cùng áp dụng được, vì chưa ai trả tiền.
  for (const page of [an, binh]) {
    await enterCode(page, code.toLowerCase())
    await expect(page.getByRole('row', { name: /^Giảm giá/ })).toBeVisible()
  }
  await an.getByRole('button', { name: 'Thanh toán mô phỏng' }).click()
  await expect(an.getByText(/^Đơn số/)).toContainText(`nhờ mã ${code}`)

  await binh.getByRole('button', { name: 'Thanh toán mô phỏng' }).click()
  await expect(binh.getByText(/^Mã này đã hết lượt/)).toBeVisible()
  await expect(binh.getByRole('row', { name: /^Giảm giá/ })).toHaveCount(0)
  await expect(binh.getByRole('timer')).toBeVisible()

  await admin.reload()
  const row = admin.getByRole('row', { name: new RegExp(code) })
  await expect(row).toContainText('1 trên 1 lượt')
  await expect(row).toContainText('Hết lượt')
  await admin.goto('/admin')
  await expect(admin.getByText(`mã ${code}`)).toBeVisible()
  for (const page of buyers) await page.context().close()
})
