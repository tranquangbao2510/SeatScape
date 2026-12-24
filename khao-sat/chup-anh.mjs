// Chụp góc nhìn từ từng ghế trong bo-cau-hoi.json rồi ghép thành ảnh A trên, B dưới, để vào anh/.
// App phải đang chạy và đã chạy `npm ci` trong frontend. Đứng ở thư mục gốc:
//   node khao-sat/chup-anh.mjs
//
// Dùng Chrome có sẵn. Muốn dùng trình duyệt khác thì đặt CHROME_PATH.
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const { chromium } = createRequire(new URL('../frontend/package.json', import.meta.url))(
  '@playwright/test',
)
const base = process.env.SEATSCAPE_URL ?? 'http://localhost:5173'
const { venues, attention } = JSON.parse(
  readFileSync(new URL('bo-cau-hoi.json', import.meta.url), 'utf8'),
)
const folder = new URL('anh/', import.meta.url)
mkdirSync(folder, { recursive: true })

const { CHROME_PATH } = process.env
const browser = await chromium.launch({
  ...(CHROME_PATH ? { executablePath: CHROME_PATH } : { channel: 'chrome' }),
  // Máy không có card đồ hoạ thì vẫn vẽ 3D được, chỉ chậm hơn.
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const context = await browser.newContext({
    viewport: { width: 960, height: 540 },
    reducedMotion: 'reduce',
  })
  await context.addInitScript(() => localStorage.setItem('seatscape.viewMode', '2d'))
  const views = new Map()
  for (const venue of venues) {
    await checkUnchanged(context, venue)
    for (const seat of venue.seats) views.set(seat.id, await takeView(context, venue.code, seat.id))
    console.log(`${venue.name}: đã chụp ${venue.seats.length} ghế`)
  }

  const page = await context.newPage()
  await page.setViewportSize({ width: 960, height: 1148 })
  for (const { pairs } of venues) {
    for (const { id, a, b } of pairs) await compose(page, id, picture(views, a), picture(views, b))
  }
  const text = `<p>Câu này chỉ để kiểm tra. Hãy chọn Ảnh ${attention.expected}.</p>`
  await compose(page, attention.id, text, text)
  console.log('Đã ghép xong ảnh, nằm trong khao-sat/anh')
} finally {
  await browser.close()
}

/** Ghế dời chỗ hay đổi công thức thì ảnh không còn khớp với điểm đã ghi, phải chọn ghế lại. */
async function checkUnchanged(context, venue) {
  const response = await context.request.get(`${base}/api/venues/${venue.code}/layout`)
  const layout = await response.json()
  const now = new Map(layout.seats.map((seat) => [seat.id, seat.view]))
  const isSame = venue.seats.every(
    ({ id, score, distance, offAxisAngle }) =>
      now.get(id)?.score === score &&
      now.get(id).distance === distance &&
      now.get(id).offAxisAngle === offAxisAngle,
  )
  if (!isSame || layout.formulaVersion !== venue.formulaVersion) {
    throw new Error(`${venue.name} đã khác lúc chọn ghế. Hãy chạy lại chon-ghe.mjs trước.`)
  }
}

async function takeView(context, venueCode, seatId) {
  const page = await context.newPage()
  await page.goto(`${base}/venues/${venueCode}`)
  // Bấm trên sơ đồ 2D thì trúng đúng ghế, không phải nhắm theo pixel trong cảnh 3D.
  await page.locator(`[data-seat="${seatId}"]`).dispatchEvent('click')
  await page.locator(`[data-view="${seatId}"]`).click()
  await page.locator('canvas').waitFor()
  // Che hết chữ, nút và điểm số để người xem chỉ thấy khung cảnh.
  await page.addStyleTag({
    content: `body * { visibility: hidden !important }
      .venue-scene { position: fixed !important; inset: 0 !important; width: auto !important;
        height: auto !important; max-width: none !important; max-height: none !important }
      .venue-scene canvas { visibility: visible !important }`,
  })
  const shoot = () => page.screenshot({ type: 'png' })
  let last = await shoot()
  for (let same = 0, tries = 0; same < 3; tries++) {
    if (tries > 60) throw new Error(`Ghế ${seatId}: cảnh không đứng yên`)
    await page.waitForTimeout(250)
    const next = await shoot()
    same = next.equals(last) ? same + 1 : 0
    last = next
  }
  await page.close()
  return last
}

function picture(views, seatId) {
  return `<img src="data:image/png;base64,${views.get(seatId).toString('base64')}">`
}

async function compose(page, id, a, b) {
  await page.setContent(`<style>
    body { margin: 0; background: #fff; font: 600 26px/1 'Segoe UI', 'DejaVu Sans', sans-serif }
    figure { margin: 0; height: 574px; position: relative }
    figcaption { height: 34px; padding-left: 8px; display: flex; align-items: center }
    img, p { display: block; width: 960px; height: 540px; margin: 0 }
    p { display: grid; place-items: center; background: #e8e8ec }
  </style>
  <figure><figcaption>Ảnh A</figcaption>${a}</figure>
  <figure><figcaption>Ảnh B</figcaption>${b}</figure>`)
  await page.evaluate(() => Promise.all([...document.images].map((image) => image.decode())))
  await page.screenshot({
    path: fileURLToPath(new URL(`${id}.jpg`, folder)),
    type: 'jpeg',
    quality: 82,
  })
}
