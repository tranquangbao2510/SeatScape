import { randomUUID } from 'node:crypto'
import { expect, test, type Browser, type Page } from '@playwright/test'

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
  // Hai trang có cùng các ô. Gõ sớm quá thì chữ nằm ở ô của trang đăng nhập rồi mất theo.
  await expect(page.getByRole('heading', { name: 'Tạo tài khoản' })).toBeVisible()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mật khẩu').fill('mat-khau-thu')
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click()

  await page.getByRole('link', { name: 'Tài khoản' }).click()
  await page.reload()
  await expect(page.getByText(email)).toBeVisible()

  await page.goto('/admin')
  await expect(page.getByText('Tài khoản này không xem được trang này')).toBeVisible()
  expect((await page.request.get('/api/admin/orders')).status()).toBe(403)

  await page.goto('/account')
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await expect(page.getByRole('heading', { name: 'Đăng nhập' })).toBeVisible()
  expect((await page.request.get('/api/orders/me')).status()).toBe(401)
})

const PASSWORD = 'mat-khau-thu'

test('đăng nhập giữa lúc chọn ghế thì ghế còn nguyên, bấm lùi một cái là về trang sự kiện', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Trạm Cuối Trên Mây' }).click()
  await page.getByRole('link', { name: /Từ/ }).last().click()
  await page.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  await page.getByRole('gridcell', { disabled: false }).first().click()
  await page.getByRole('button', { name: 'Đăng nhập để giữ ghế' }).click()
  await page.getByRole('link', { name: 'Tạo tài khoản' }).click()
  await expect(page.getByRole('heading', { name: 'Tạo tài khoản' })).toBeVisible()
  await page.getByLabel('Email').fill(`e2e-${randomUUID()}@example.com`)
  await page.getByLabel('Mật khẩu').fill(PASSWORD)
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click()

  await expect(page.getByRole('button', { name: 'Giữ ghế' })).toBeVisible()
  await expect(page.getByRole('list', { name: 'Ghế đang chọn' }).getByRole('listitem')).toHaveCount(
    1,
  )
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Chọn suất' })).toBeVisible()
})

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

async function openMap(page: Page, path: string) {
  await page.goto(path)
  await page.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  await expect(page.getByRole('grid')).toBeVisible()
}

/** Bốn ghế liền nhau chưa có ai giữ, để chạy lại test ngay vẫn được. */
async function freeSeats(page: Page): Promise<string[]> {
  const labels = await page
    .getByRole('gridcell', { disabled: false })
    .evaluateAll((seats) =>
      seats.map((seat) => seat.getAttribute('aria-label')!.split(' điểm')[0]!),
    )
  return labels.slice(0, 4)
}

const seatIn = (page: Page, name: string) =>
  page.getByRole('gridcell', { name: new RegExp(`^${name} điểm`) })

test('hai người giành ghế: người sau được báo ghế nào đã mất và không giữ ghế nào', async ({
  browser,
}) => {
  const [an, binh] = [await newPerson(browser), await newPerson(browser)]
  await an.goto('/')
  await an.getByRole('link', { name: 'Trạm Cuối Trên Mây' }).click()
  await an.getByRole('link', { name: /Từ/ }).last().click()
  await expect(an).toHaveURL(/\/sessions\/\d+$/)
  const path = new URL(an.url()).pathname
  await openMap(an, path)
  await openMap(binh, path)
  const [a, b, c] = (await freeSeats(an)) as [string, string, string]

  for (const name of [b, c]) await seatIn(binh, name).click()
  // Chặn lượt hỏi của Bình để Bình chưa kịp thấy An lấy ghế.
  await binh.route('**/availability', (route) => route.abort())
  for (const name of [a, b]) await seatIn(an, name).click()
  await an.getByRole('button', { name: 'Giữ ghế' }).click()
  await expect(an.getByRole('timer')).toHaveText(/^(10:00|9:5\d)$/)

  await binh.getByRole('button', { name: 'Giữ ghế' }).click()
  const [, row, number] = /^Hàng (\S+), ghế (\d+)/.exec(b)!
  await expect(
    binh.getByText(`Ghế ${row}${number} vừa có người khác lấy nên chưa giữ được ghế nào.`),
  ).toBeVisible()
  await expect(binh.getByRole('timer')).toHaveCount(0)
  await binh.unroute('**/availability')
  await expect(seatIn(binh, b)).toHaveAccessibleName(/đang có người giữ$/)
  await expect(seatIn(binh, c)).toHaveAttribute('aria-selected', 'true')

  // An tải lại trang thì vẫn đang giữ. Bỏ giữ thì Bình thấy ghế trống lại sau vài giây.
  await an.reload()
  await expect(an.getByRole('timer')).toHaveText(/^9:/)
  for (const name of [a, b]) {
    await expect(seatIn(an, name)).toHaveAttribute('aria-selected', 'true')
  }
  await an.getByRole('button', { name: 'Bỏ giữ' }).click()
  await expect(an.getByRole('timer')).toHaveCount(0)
  await expect(seatIn(binh, b)).toHaveAttribute('aria-disabled', 'false')
  await an.context().close()
  await binh.context().close()
})

test('mua vé: bị từ chối thì thử lại được, xong thì có mã QR, người khác không xem được', async ({
  browser,
}) => {
  const [an, binh] = [await newPerson(browser), await newPerson(browser)]
  await an.goto('/')
  await an.getByRole('link', { name: 'Trạm Cuối Trên Mây' }).click()
  await an.getByRole('link', { name: /Từ/ }).last().click()
  await expect(an).toHaveURL(/\/sessions\/\d+$/)
  const path = new URL(an.url()).pathname
  await openMap(an, path)
  // Ghế này bán thật trong database của app, nên mỗi lần chạy chỉ mua một ghế.
  const [seat] = (await freeSeats(an)) as [string]
  await seatIn(an, seat).click()
  await an.getByRole('button', { name: 'Giữ ghế' }).click()
  await an.getByRole('button', { name: 'Thanh toán' }).click()

  const pay = an.getByRole('button', { name: /^Thanh toán mô phỏng/ })
  await expect(an.getByText('Đây là thanh toán mô phỏng.')).toBeVisible()
  await an.getByLabel('Bị ngân hàng từ chối').check()
  await pay.click()
  await expect(an.getByRole('alert')).toHaveText(/^Thanh toán bị từ chối/)
  await an.getByLabel('Thanh toán thành công').check()
  await pay.click()

  const [, row, number] = /^Hàng (\S+), ghế (\d+)/.exec(seat)!
  await expect(an).toHaveURL(/\/orders\/\d+$/)
  await expect(an.getByRole('img', { name: `Mã QR của vé ghế ${row}${number}` })).toBeVisible()
  const orderApi = `/api${new URL(an.url()).pathname}`
  expect((await an.request.get(orderApi)).status()).toBe(200)
  expect((await binh.request.get(orderApi)).status()).toBe(404)

  await openMap(binh, path)
  await expect(seatIn(binh, seat)).toHaveAccessibleName(/đã bán$/)
  await an.getByRole('link', { name: 'Tất cả vé của tôi' }).click()
  await expect(an.getByRole('link', { name: /^Trạm Cuối Trên Mây.*₫$/ })).toHaveCount(1)
  await expect(an.getByRole('link', { name: /Thanh toán lỗi$/ })).toHaveCount(1)
  await an.context().close()
  await binh.context().close()
})

test('đang giữ ghế ở ba suất thì dòng nhắc không che mất phần cuối trang', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  // Chỉ thử phần bày trang, nên giả câu trả lời của backend cho khỏi giữ ghế thật.
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: { user: { email: 'an@example.com', role: 'USER' } } }),
  )
  await page.route('**/api/sessions/*/availability', (route) =>
    route.fulfill({ json: { myHold: { seatIds: [1], total: 1, msLeft: 500_000 } } }),
  )
  await page.addInitScript(() => {
    const until = Date.now() + 500_000
    const held = [1, 2, 3].map((id) => ({ id, title: 'Trạm Cuối Trên Mây', until }))
    localStorage.setItem('seatscape.held', JSON.stringify(held))
  })
  await page.goto('/events/4')
  const reminder = page.getByRole('complementary', { name: 'Ghế đang giữ' })
  await expect(reminder.getByRole('link')).toHaveCount(3)

  const last = page.locator('.session-list a').last()
  await expect
    .poll(async () => {
      // Lần nào cũng cuộn lại: danh sách suất có thể hiện ra sau dòng nhắc, và làm trang dài thêm.
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
      const [bar, link] = [await reminder.boundingBox(), await last.boundingBox()]
      return link!.y + link!.height - bar!.y
    })
    .toBeLessThanOrEqual(0)
})
