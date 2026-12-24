// Đo độ mượt của cảnh 3D trên máy này. App phải đang chạy. Đứng ở frontend:
//   node perf/fps.mjs [mã khán phòng] [rộng x cao] [mật độ điểm ảnh] [--khong-gioi-han]
//   node perf/fps.mjs concert-01 1920x1080 1
//
// Mở Chrome thật, kéo chuột liên tục để cảnh phải vẽ lại, rồi ghi khoảng cách giữa các khung hình.
// Chỉ đếm khung nào thật sự có vẽ cảnh. Đừng thu nhỏ hay che cửa sổ Chrome trong lúc đo.
//
// Bình thường Chrome chờ màn hình nên không vượt quá 60 FPS trên màn hình 60 Hz. Thêm
// --khong-gioi-han để bỏ việc chờ, xem máy còn dư sức bao nhiêu.
import { chromium } from '@playwright/test'
import { loadEnv } from 'vite'

const [venue = 'concert-01', size = '1920x1080', density = '1'] = process.argv
  .slice(2)
  .filter((arg) => !arg.startsWith('--'))
const isUnlimited = process.argv.includes('--khong-gioi-han')
const [width, height] = size.split('x').map(Number)
const SECONDS = 8
const env = loadEnv('development', '..', ['FRONTEND_'])
const url = `http://localhost:${env.FRONTEND_PORT ?? 5173}`

const browser = await chromium.launch({
  channel: 'chrome',
  headless: false,
  args: isUnlimited ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [],
})
try {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: Number(density),
  })
  const layout = await (await page.request.get(`${url}/api/venues/${venue}/layout`)).json()
  await page.addInitScript(() => {
    window.draws_ = 0
    window.triangles_ = 0
    const prototype = WebGL2RenderingContext.prototype
    // Lần vẽ nào Three.js cũng xoá trước, nên có xoá là có vẽ.
    const clear = prototype.clear
    prototype.clear = function (...args) {
      window.draws_++
      return clear.apply(this, args)
    }
    // Vị trí của số đỉnh, rồi của số bản sao trong tham số của từng lệnh vẽ.
    for (const [name, verticesAt, copiesAt] of [
      ['drawElements', 1],
      ['drawArrays', 2],
      ['drawElementsInstanced', 1, 4],
      ['drawArraysInstanced', 2, 3],
    ]) {
      const draw = prototype[name]
      prototype[name] = function (...args) {
        window.triangles_ += (args[verticesAt] / 3) * (copiesAt ? args[copiesAt] : 1)
        return draw.apply(this, args)
      }
    }
    window.addEventListener('pointerdown', (event) => (window.pointer_ = event.pointerId), true)
  })
  await page.goto(`${url}/venues/${venue}`)
  await page.locator('canvas').waitFor()
  await page.waitForTimeout(3000)

  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'không rõ'
  })
  console.log(
    `${layout.name}, ${layout.seats.length} ghế, ${size}, mật độ ${density}${isUnlimited ? ', không chờ màn hình' : ''}`,
  )
  console.log(`Card đồ hoạ: ${gpu}`)
  const pixels = await page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    return `${canvas.width}x${canvas.height}`
  })
  console.log(`Số điểm ảnh thật sự vẽ: ${pixels}`)

  await measure(page, 'Xoay toàn cảnh')

  // Rê chuột dọc giữa màn hình, từ xa lại gần, tới khi trúng hàng cuối rồi ngồi vào đó.
  const { section, row } = layout.seats.at(-1)
  const lastRow = `${section === 'MAIN' ? 'Hàng' : `${section}, hàng`} ${row}, ghế`
  await page.getByRole('button', { name: 'Về góc ban đầu' }).click()
  await page.waitForTimeout(500)
  const hovered = page.getByRole('status').filter({ hasText: lastRow })
  for (let y = height * 0.3; y < height * 0.8 && !(await hovered.isVisible()); y += 2) {
    await page.mouse.move(width * 0.5, y)
    await page.waitForTimeout(50)
  }
  if (!(await hovered.isVisible())) throw new Error(`Không rê trúng hàng cuối: ${lastRow}`)
  await page.mouse.down()
  await page.mouse.up()
  const viewButton = page.getByText(/^Xem từ /).first()
  await viewButton.click()
  await page.waitForTimeout(2500)
  await measure(page, `Ngồi nhìn quanh (${await viewButton.textContent()})`)

  // So ghế hàng cuối với ghế đầu tiên của phòng. Nặng hơn vì mỗi khung hình vẽ phòng hai lần.
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  await page.getByRole('gridcell').first().focus()
  await page.keyboard.press('Space')
  await page.getByRole('button', { name: /^So sánh/ }).click()
  await page.waitForTimeout(1000)
  await measure(page, 'So sánh hai ghế, kéo một bên', '.compare-view')
} finally {
  await browser.close()
}

async function measure(page, name, target = 'canvas') {
  const box = await page.locator(target).first().boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  // Chuột do Playwright gửi tới chậm hơn 60 lần một giây, nên lần dời chuột phải phát ngay trong
  // trang, mỗi khung hình một lần.
  const times = await page.evaluate(
    ({ box, target, duration }) =>
      new Promise((resolve) => {
        const dragged = document.querySelector(target)
        const frames = []
        const start = performance.now()
        let drawn = window.draws_
        const next = (now) => {
          if (window.draws_ > drawn) {
            frames.push(now)
            window.lastTriangles_ = window.triangles_
          }
          drawn = window.draws_
          window.triangles_ = 0
          const turn = (performance.now() - start) / 1000
          dragged.dispatchEvent(
            new PointerEvent('pointermove', {
              bubbles: true,
              pointerId: window.pointer_,
              pointerType: 'mouse',
              buttons: 1,
              clientX: box.x + box.width * (0.5 + 0.2 * Math.sin(turn)),
              clientY: box.y + box.height * (0.5 + 0.05 * Math.sin(turn * 1.7)),
            }),
          )
          if (turn * 1000 < duration) requestAnimationFrame(next)
          else resolve(frames)
        }
        requestAnimationFrame(next)
      }),
    { box, target, duration: SECONDS * 1000 },
  )
  await page.mouse.up()
  if (times.length < 10) throw new Error(`${name}: chỉ thấy ${times.length} khung có vẽ cảnh`)
  const gaps = times.slice(1).map((time, i) => time - times[i])
  gaps.sort((a, b) => a - b)
  const at = (share) => gaps[Math.floor((gaps.length - 1) * share)].toFixed(1)
  const fps = ((gaps.length * 1000) / (times.at(-1) - times[0])).toFixed(1)
  const triangles = Math.round(await page.evaluate(() => window.lastTriangles_)).toLocaleString(
    'vi-VN',
  )
  console.log(
    `${name}: ${fps} FPS, giữa ${at(0.5)} ms, 95% dưới ${at(0.95)} ms, ${triangles} tam giác`,
  )
}
