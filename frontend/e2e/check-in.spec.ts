import { randomUUID } from 'node:crypto'
import { expect, test, type Browser, type Page } from '@playwright/test'
import { loadEnv } from 'vite'
import type { OrderWithTickets } from '../src/order/orders'

const env = loadEnv('development', '..', ['ADMIN_'])

test.use({ viewport: { width: 1280, height: 720 } })

/** Mua một vé qua API cho nhanh, vì mua bằng giao diện đã có test riêng. Trả về trang vé của người mua. */
async function buyTicket(browser: Browser) {
  const page = await (await browser.newContext()).newPage()
  await page.goto('/')
  await page.getByRole('link', { name: 'Trạm Cuối Trên Mây' }).click()
  await page.getByRole('link', { name: /Từ/ }).last().click()
  await expect(page).toHaveURL(/\/sessions\/\d+$/)
  const sessionId = Number(new URL(page.url()).pathname.split('/').at(-1))

  const email = `e2e-${randomUUID()}@example.com`
  const bought = await page.evaluate(
    async ({ sessionId, email }) => {
      const post = async (path: string, body: object | URLSearchParams) => {
        const isForm = body instanceof URLSearchParams
        const token = /XSRF-TOKEN=([^;]*)/.exec(document.cookie)![1]!
        const response = await fetch(path, {
          method: 'POST',
          headers: {
            'X-XSRF-TOKEN': token,
            ...(!isForm && { 'Content-Type': 'application/json' }),
          },
          body: isForm ? body : JSON.stringify(body),
        })
        if (!response.ok) throw new Error(`${path}: ${response.status}`)
        return response
      }
      const account = { email, password: 'mat-khau-thu' }
      await post('/api/auth/register', account)
      await post('/api/auth/login', new URLSearchParams(account))
      const base = `/api/sessions/${sessionId}`
      const { seats } = await (await fetch(`${base}/layout`)).json()
      const { held, sold } = await (await fetch(`${base}/availability`)).json()
      const seat = seats.find(({ id }: { id: number }) => ![...held, ...sold].includes(id))
      const holds = await post(`${base}/holds`, { seatIds: [seat.id] })
      const { seatIds, total } = (await holds.json()).myHold
      const order = await post('/api/orders', {
        sessionId,
        seatIds,
        total,
        idempotencyKey: 'e2e',
        simulatedPayment: 'SUCCESS',
      })
      return (await order.json()) as OrderWithTickets
    },
    { sessionId, email },
  )
  await page.goto(`/orders/${bought.order.id}`)
  return { page, sessionId, ticket: bought.tickets[0]! }
}

/** Camera giả, quay tấm ảnh đặt bằng `showToCamera`. Ảnh vẫn đi qua thẻ video và bộ đọc mã thật. */
const useFakeCamera = (page: Page) =>
  page.addInitScript(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 1280
    canvas.height = 720
    const context = canvas.getContext('2d')!
    const photo = new Image()
    setInterval(() => {
      context.fillStyle = '#777'
      context.fillRect(0, 0, 1280, 720)
      if (!photo.src || !photo.complete) return
      // Người cầm vé không bao giờ cầm thật thẳng.
      context.setTransform(1, 0.12, -0.12, 1, 520, 180)
      context.drawImage(photo, 0, 0, 340, 340)
      context.resetTransform()
    }, 50)
    navigator.mediaDevices.getUserMedia = async () => canvas.captureStream()
    Object.assign(window, { showToCamera: (url: string) => (photo.src = url) })
  })

test('soát vé: camera cho vào một lần, ảnh chụp lại của vé đó và vé suất khác bị từ chối', async ({
  page,
  browser,
}) => {
  test.skip(!env.ADMIN_EMAIL, 'Cần ADMIN_EMAIL và ADMIN_PASSWORD trong .env')
  const { page: buyer, sessionId, ticket } = await buyTicket(browser)
  const qr = await buyer.getByRole('img', { name: /^Mã QR của vé/ }).screenshot()

  await useFakeCamera(page)
  await page.goto('/admin/check-in')
  await page.getByLabel('Email').fill(env.ADMIN_EMAIL!)
  await page.getByLabel('Mật khẩu').fill(env.ADMIN_PASSWORD!)
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
  await page.locator(`a[href="/admin/check-in/${sessionId}"]`).click()
  await expect(page.getByText('Đưa mã QR trên vé vào hình.')).toBeVisible()

  await page.evaluate(
    (url) => (window as unknown as { showToCamera(url: string): void }).showToCamera(url),
    `data:image/png;base64,${qr.toString('base64')}`,
  )
  await expect(page.getByRole('heading', { name: 'Vé hợp lệ, cho vào' })).toBeVisible()
  await expect(page.getByText(`Ghế ${ticket.seat.row}${ticket.seat.number}`)).toBeVisible()
  await page.getByRole('button', { name: 'Quét vé tiếp' }).click()
  await expect(page.getByText(/^Vé này vừa quét rồi/)).toBeVisible()

  await page
    .getByLabel('Chụp hoặc chọn ảnh mã QR')
    .setInputFiles({ name: 've.png', mimeType: 'image/png', buffer: qr })
  await expect(page.getByRole('heading', { name: 'Vé đã dùng' })).toBeVisible()

  await buyer.reload()
  await expect(buyer.getByText(/^Đã dùng lúc/)).toBeVisible()
  const code = await buyer.locator('.ticket-token').textContent()

  // Trả lại thì chính vé đó vào được lần nữa, và người ở cửa thấy nó từng được trả.
  await page.getByRole('link', { name: 'Trả vé về chưa dùng' }).click()
  await page.getByRole('button', { name: `Trả vé số ${ticket.id}`, exact: true }).click()
  await page.getByLabel('Vì sao trả?').fill('Quét nhầm người')
  await page.getByRole('button', { name: 'Trả về chưa dùng' }).click()
  await expect(page.getByRole('status')).toContainText(`Đã trả vé số ${ticket.id}`)
  // Database dùng lại thì nhật ký còn dòng của những lần chạy trước.
  const trace = page.getByRole('listitem').filter({ hasText: `Vé số ${ticket.id},` })
  await expect(trace).toContainText('Lý do: Quét nhầm người')
  await buyer.reload()
  await expect(buyer.getByText(/^Đã dùng lúc/)).toHaveCount(0)
  await page.getByRole('link', { name: 'Soát vé', exact: true }).click()
  await page.getByLabel('Mã vé').fill(code!)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Vé hợp lệ, cho vào' })).toBeVisible()
  await expect(page.getByText(/^Vé này từng quét nhầm/)).toBeVisible()

  await page.getByRole('link', { name: 'Chọn suất khác' }).click()
  await page.locator(`.session-list a:not([href="/admin/check-in/${sessionId}"])`).first().click()
  // Gõ như máy quét cầm tay: hết mã thì Enter.
  await page.getByLabel('Mã vé').pressSequentially(code!)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Vé của suất khác' })).toBeVisible()
  await buyer.context().close()
})
