import { randomUUID } from 'node:crypto'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { loadEnv } from 'vite'

const env = loadEnv('development', '..', ['ADMIN_'])
const PASSWORD = 'mat-khau-thu'

test.use({ viewport: { width: 1280, height: 720 } })

/** Ngày xa hơn mọi suất mẫu, để không đụng phòng. Mỗi lần chạy một ngày khác nhau. */
const day = new Date(Date.now() + (60 + Math.floor(Math.random() * 250)) * 86_400_000)
  .toISOString()
  .slice(0, 10)

/** Một người mới, có cookie riêng như dùng máy khác. */
async function newPerson(browser: Browser): Promise<Page> {
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.goto('/register')
  await page.getByLabel('Email').fill(`e2e-${randomUUID()}@example.com`)
  await page.getByLabel('Mật khẩu').fill(PASSWORD)
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click()
  await expect(page.getByRole('link', { name: 'Tài khoản' })).toBeVisible()
  return page
}

/** Tạo một sự kiện có đúng một suất. Trả về trang của suất đó. */
async function addSession(admin: Page, title: string): Promise<string> {
  await admin.goto('/admin/events/new')
  await admin.getByLabel('Email').fill(env.ADMIN_EMAIL!)
  await admin.getByLabel('Mật khẩu').fill(env.ADMIN_PASSWORD!)
  await admin.getByRole('button', { name: 'Đăng nhập' }).click()
  await admin.getByLabel('Tên sự kiện').fill(title)
  await admin.getByLabel('Thời lượng (phút)').fill('90')
  await admin.getByLabel('Giới thiệu').fill('Phim để thử huỷ vé.')
  await admin.getByRole('button', { name: 'Tạo sự kiện' }).click()
  await admin.getByRole('link', { name: 'Thêm suất' }).click()
  await admin.getByLabel('Phòng').selectOption({ label: 'Rạp Sao Đêm, phòng 1 (150 ghế)' })
  await admin.getByLabel('Từ ngày').fill(day)
  await admin.getByLabel(/^Giờ diễn/).fill('9:00')
  await admin.getByLabel('Cả phòng (đồng)').fill('50000')
  await admin.getByRole('button', { name: 'Thêm 1 suất' }).click()
  await admin.getByRole('main').getByRole('link', { name: /09:00/ }).click()
  await expect(admin.getByRole('heading', { name: 'Sửa suất' })).toBeVisible()
  return admin.url()
}

const seatIn = (page: Page, number: number) =>
  page.getByRole('gridcell', { name: new RegExp(`^Hàng A, ghế ${number},`) })

async function holdSeats(page: Page, path: string, numbers: number[]) {
  await page.goto(path)
  await page.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  for (const number of numbers) await seatIn(page, number).click()
  await page.getByRole('button', { name: 'Giữ ghế' }).click()
  await expect(page.getByRole('timer')).toBeVisible()
}

async function pay(page: Page) {
  await page.getByRole('button', { name: 'Thanh toán' }).click()
  await page.getByRole('button', { name: 'Thanh toán mô phỏng' }).click()
  await expect(page.getByRole('heading', { name: 'Đã có vé' })).toBeVisible()
}

test('khách huỷ một vé thì ghế bán lại được, quản trị huỷ suất thì ai cũng được báo', async ({
  page: admin,
  browser,
}) => {
  test.skip(!env.ADMIN_EMAIL, 'Cần ADMIN_EMAIL và ADMIN_PASSWORD trong .env')
  test.setTimeout(90_000)
  const editUrl = await addSession(admin, `Phim huỷ ${randomUUID().slice(0, 8)}`)
  const sessionId = /\/sessions\/(\d+)$/.exec(editUrl)![1]!
  const path = `/sessions/${sessionId}`
  const [an, binh, chi] = [
    await newPerson(browser),
    await newPerson(browser),
    await newPerson(browser),
  ]

  await holdSeats(an, path, [1, 2])
  await pay(an)
  const ticket = an.getByRole('listitem').filter({ has: an.getByRole('img', { name: /ghế A1$/ }) })
  const oldCode = (await ticket.locator('.ticket-token').textContent())!
  await an.getByRole('button', { name: 'Huỷ vé' }).click()
  await an.getByLabel(/^Ghế A1/).check()
  await an.getByRole('button', { name: /^Huỷ 1 vé, hoàn 50\.000/ }).click()
  await expect(an.getByText(/^Đã huỷ vé ghế A1, hoàn 50\.000/)).toBeFocused()
  await expect(an.getByRole('img', { name: /^Mã QR/ })).toHaveCount(1)

  // Bình mua lại đúng ghế đó. Mã cũ của An không vào cửa được nữa.
  await holdSeats(binh, path, [1])
  await pay(binh)
  await admin.goto(`/admin/check-in/${sessionId}`)
  await admin.getByLabel('Mã vé').fill(oldCode)
  await admin.keyboard.press('Enter')
  await expect(admin.getByRole('heading', { name: 'Vé đã bị huỷ' })).toBeVisible()

  // Chi đang giữ ghế khác đúng lúc quản trị huỷ suất.
  await holdSeats(chi, path, [5])
  await admin.goto(editUrl)
  await admin.getByRole('button', { name: 'Huỷ suất này' }).click()
  await expect(admin.getByText(/^Đã bán 2 vé, sẽ hoàn 100\.000/)).toBeVisible()
  await admin.getByLabel(/^Lý do/).fill('Máy chiếu hỏng')
  await admin.getByRole('button', { name: 'Huỷ suất và hoàn tiền' }).click()
  await expect(admin.getByRole('status')).toContainText(/Đã hoàn 100\.000.*cho 2 vé/)

  await expect(chi.getByRole('heading', { name: 'Suất diễn đã bị huỷ' })).toBeVisible({
    timeout: 15_000,
  })
  await expect(chi.getByText('Lý do: Máy chiếu hỏng')).toBeVisible()

  await an.goto('/account')
  await an.getByRole('link', { name: /Ban tổ chức huỷ suất, hoàn 100\.000/ }).click()
  await expect(an.getByText('Lý do: Máy chiếu hỏng')).toBeVisible()
  await expect(an.getByRole('img', { name: /^Mã QR/ })).toHaveCount(0)
  await expect(an.getByRole('button', { name: 'Huỷ vé' })).toHaveCount(0)

  for (const person of [an, binh, chi]) await person.context().close()
})
