import { randomUUID } from 'node:crypto'
import { expect, test, type Browser } from '@playwright/test'
import { loadEnv } from 'vite'

const env = loadEnv('development', '..', ['ADMIN_'])

test.use({ viewport: { width: 1280, height: 720 } })

/** Mỗi người một trình duyệt riêng, đã có tài khoản. */
async function newBuyer(browser: Browser) {
  const page = await (await browser.newContext()).newPage()
  await page.goto('/register')
  await page.getByLabel('Email').fill(`e2e-${randomUUID()}@example.com`)
  await page.getByLabel('Mật khẩu').fill('mat-khau-thu')
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click()
  await expect(page).toHaveURL('/')
  return page
}

test('quản trị bật hàng chờ: người đầu được chọn ghế, người sau chờ rồi tự vào khi có chỗ', async ({
  page: admin,
  browser,
}) => {
  test.skip(!env.ADMIN_EMAIL, 'Cần ADMIN_EMAIL và ADMIN_PASSWORD trong .env')
  await admin.goto('/')
  await admin.getByRole('link', { name: 'Tiệm Đồng Hồ Ngược' }).click()
  await admin.getByRole('link', { name: /Từ/ }).last().click()
  await expect(admin).toHaveURL(/\/sessions\/\d+$/)
  const sessionUrl = new URL(admin.url()).pathname

  await admin.goto('/admin/queues')
  await admin.getByLabel('Email').fill(env.ADMIN_EMAIL!)
  await admin.getByLabel('Mật khẩu').fill(env.ADMIN_PASSWORD!)
  await admin.getByRole('button', { name: 'Đăng nhập' }).click()
  // Các suất xếp theo giờ diễn, nên suất vừa mở là dòng cuối của phim này.
  const row = admin.getByRole('row', { name: /Tiệm Đồng Hồ Ngược/ }).last()
  const toggle = row.getByRole('checkbox', { name: 'Bật hàng chờ' })
  await toggle.click()
  const limit = row.getByRole('spinbutton', { name: 'Cho vào cùng lúc' })
  try {
    await limit.fill('1')
    await row.getByRole('button', { name: 'Lưu' }).click()
    await expect(row.getByRole('button', { name: 'Lưu' })).toBeHidden()

    const first = await newBuyer(browser)
    await first.goto(sessionUrl)
    await expect(first.getByText(/để chọn ghế/).first()).toBeVisible()
    await expect(first.getByRole('timer')).toHaveText(/^(9|10):\d\d$/)

    const second = await newBuyer(browser)
    await second.goto(sessionUrl)
    await expect(second.getByText('Bạn là người kế tiếp')).toBeVisible()
    await expect(second.getByRole('button', { name: 'Giữ ghế' })).toHaveCount(0)

    // Số người ở trang quản trị tự cập nhật.
    await expect(row.getByRole('cell').nth(2)).toHaveText('1', { timeout: 10_000 })
    await expect(row.getByRole('cell').nth(3)).toHaveText('1')

    await limit.fill('2')
    await row.getByRole('button', { name: 'Lưu' }).click()
    await expect(second.getByRole('button', { name: 'Giữ ghế' })).toBeVisible({ timeout: 10_000 })
    await second.context().close()
    await first.context().close()
  } finally {
    await toggle.setChecked(false)
    await expect(limit).toBeHidden()
  }
})
