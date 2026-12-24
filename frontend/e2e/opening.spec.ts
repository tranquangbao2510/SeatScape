import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { loadEnv } from 'vite'
import { toVietnam } from '../src/admin/showtimes'

const env = loadEnv('development', '..', ['ADMIN_'])

test.use({ viewport: { width: 1280, height: 720 } })

/** Ngày xa hơn mọi suất mẫu, để không đụng phòng. Mỗi lần chạy một ngày khác nhau. */
const day = new Date(Date.now() + (60 + Math.floor(Math.random() * 250)) * 86_400_000)
  .toISOString()
  .slice(0, 10)

async function register(page: Page) {
  await page.goto('/register')
  await page.getByLabel('Email').fill(`e2e-${randomUUID()}@example.com`)
  await page.getByLabel('Mật khẩu').fill('mat-khau-thu')
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click()
  await expect(page).toHaveURL('/')
}

test('hẹn giờ mở bán: khách đếm ngược, chọn sẵn ghế, tới giờ là giữ được; suất có hàng chờ thì tự vào', async ({
  page: admin,
  browser,
}) => {
  test.skip(!env.ADMIN_EMAIL, 'Cần ADMIN_EMAIL và ADMIN_PASSWORD trong .env')
  // Ô giờ chỉ tới phút, nên phải chờ thật tới đầu một phút.
  test.setTimeout(180_000)
  const title = `Mở bán ${randomUUID().slice(0, 8)}`
  await admin.goto('/admin/events/new')
  await admin.getByLabel('Email').fill(env.ADMIN_EMAIL!)
  await admin.getByLabel('Mật khẩu').fill(env.ADMIN_PASSWORD!)
  await admin.getByRole('button', { name: 'Đăng nhập' }).click()
  await admin.getByLabel('Tên sự kiện').fill(title)
  await admin.getByLabel('Thời lượng (phút)').fill('90')
  await admin.getByLabel('Giới thiệu').fill('Phim để chạy thử.')
  await admin.getByRole('button', { name: 'Tạo sự kiện' }).click()

  await admin.getByRole('link', { name: 'Thêm suất' }).click()
  await admin.getByLabel('Phòng').selectOption({ label: 'Rạp Sao Đêm, phòng 1 (150 ghế)' })
  await admin.getByLabel('Từ ngày').fill(day)
  await admin.getByLabel(/^Giờ diễn/).fill('9:00, 14:00')
  await admin.getByLabel('Cả phòng (đồng)').fill('50000')
  await admin.getByRole('checkbox', { name: /^Hẹn giờ mở bán/ }).check()
  // Còn ít nhất 40 giây để khách kịp vào trước.
  const opening = toVietnam(new Date(Date.now() + 100_000))
  await admin.getByLabel('Ngày mở bán').fill(opening.date)
  await admin.getByLabel('Giờ mở bán', { exact: true }).fill(opening.time)
  await admin.getByRole('button', { name: 'Thêm 2 suất' }).click()
  await expect(admin.getByRole('status')).toHaveText('Đã thêm 2 suất.')
  await expect(admin.getByText(`Mở bán ${opening.time}`)).toHaveCount(2)
  const eventUrl = new URL(admin.url()).pathname

  await admin.goto('/admin/queues')
  const row = admin.getByRole('row', { name: new RegExp(`${title}.*14:00`) })
  await row.getByRole('checkbox', { name: 'Bật hàng chờ' }).click()
  await expect(row.getByRole('spinbutton', { name: 'Cho vào cùng lúc' })).toBeVisible()

  const guest = await (await browser.newContext()).newPage()
  await register(guest)
  await guest.getByRole('link', { name: title }).click()
  await expect(guest.getByText(`Mở bán lúc ${opening.time}`)).toBeVisible()
  const queued = await guest.context().newPage()
  await queued.goto(guest.url())
  await queued.getByRole('link', { name: /14:00/ }).click()
  await expect(queued.getByText(/bốc thăm/)).toBeVisible()
  await expect(queued.getByRole('timer')).toHaveText(/^\d:\d\d$/)

  await guest.getByRole('link', { name: /09:00/ }).click()
  await guest.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  await expect(guest.getByRole('timer')).toHaveText(/^\d:\d\d$/)
  await guest.getByRole('gridcell', { name: /^Hàng E, ghế 5,/ }).click()
  const hold = guest.getByRole('button', { name: 'Giữ ghế' })
  await expect(hold).toHaveAttribute('aria-disabled', 'true')
  // Không có force thì Playwright chờ tới lúc nút hết mờ mới bấm.
  await hold.click({ force: true })
  await expect(guest.getByText(/^Chưa tới giờ mở bán/).first()).toBeVisible()

  // Không ai tải lại trang.
  await expect(hold).toHaveAttribute('aria-disabled', 'false', { timeout: 110_000 })
  await expect(guest.getByText('Đã mở bán, giữ ghế được rồi.')).toBeVisible()
  await hold.click()
  await expect(guest.getByRole('button', { name: 'Thanh toán' })).toBeVisible()
  await expect(queued.getByText(/để chọn ghế/).first()).toBeVisible({ timeout: 15_000 })

  // Dọn: bỏ giữ rồi xoá cả hai suất, sự kiện hết hiện ra với khách.
  await guest.getByRole('button', { name: 'Bỏ giữ' }).click()
  await expect(hold).toBeVisible()
  await guest.context().close()
  await admin.goto(eventUrl)
  for (const left of [1, 0]) {
    await admin.getByRole('main').getByRole('link', { name: /00/ }).first().click()
    await admin.getByRole('button', { name: 'Xoá suất này' }).click()
    await expect(admin.getByRole('status')).toContainText('Đã xoá suất')
    await expect(admin.getByRole('main').getByRole('link', { name: /00/ })).toHaveCount(left)
  }
})
