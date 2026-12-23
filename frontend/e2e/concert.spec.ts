import { expect, test, type Page } from '@playwright/test'
import { seatCode, seatName } from '../src/venue/seatSelection'
import type { VenueLayout } from '../src/venue/venueLayout'
import { pixelOf, takeScene, VIEWPORT, waitUntilStill } from './scene'

test.use({ viewport: VIEWPORT, contextOptions: { reducedMotion: 'reduce' } })

async function openConcert(page: Page): Promise<VenueLayout> {
  const response = await page.request.get('/api/venues/concert-01/layout')
  const layout = (await response.json()) as VenueLayout
  await page.goto('/?venue=concert-01')
  await expect(page.locator('canvas')).toBeVisible()
  await waitUntilStill(page)
  return layout
}

const seatsOf = (layout: VenueLayout, section: string) =>
  layout.seats.filter((seat) => seat.section === section)

test('mở phòng concert không có lỗi, chuyển qua lại với rạp phim được', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const layout = await openConcert(page)
  expect(layout.seats.length).toBeGreaterThan(1900)
  await expect(page.getByRole('heading', { name: layout.name })).toBeVisible()

  await page.getByRole('link', { name: 'Rạp phim' }).click()
  await expect(page.getByText('150 ghế, 10 hàng từ A đến J')).toBeVisible()
  expect(errors).toEqual([])
})

test('rê chuột vào ghế ở sàn và khán đài cong hiện đúng tên ghế đó', async ({ page }) => {
  test.slow()
  const layout = await openConcert(page)
  // Mỗi khu lấy đều 15 ghế từ đầu tới cuối, gồm cả hai ghế ngoài cùng. Từ hàng F của tầng 1 trở ra
  // sau thì bị tầng 2 che khi đứng ở góc ban đầu, phải xoay phòng mới bấm được.
  const sample = ['Sàn', 'Tầng 1', 'Tầng 2'].flatMap((section) => {
    const seats = seatsOf(layout, section).filter((s) => section !== 'Tầng 1' || s.row <= 'E')
    return Array.from({ length: 15 }, (_, i) => seats[Math.round((i * (seats.length - 1)) / 14)]!)
  })
  for (const seat of sample) {
    const { x, y } = pixelOf(seat, layout)
    await page.mouse.move(x, y)
    await expect(page.getByRole('status')).toHaveText(`${seatName(seat)}: ${seat.view.score} điểm`)
  }
})

test('chọn ghế khán đài rồi ngồi thử, bảng điểm nói về sân khấu', async ({ page }) => {
  const layout = await openConcert(page)
  const seat = seatsOf(layout, 'Tầng 2').at(-1)!
  const { x, y } = pixelOf(seat, layout)
  await page.mouse.click(x, y)

  await page.mouse.move(5, 300)
  const overview = await waitUntilStill(page)

  const panel = page.getByRole('region', { name: `Điểm ghế ${seatCode(seat)}` })
  await expect(panel).toContainText(`${seat.view.score} điểm`)
  await expect(panel).toContainText('Khoảng cách')
  await expect(panel).not.toContainText('màn hình')

  await page.getByText(`Xem từ ${seatCode(seat)}`, { exact: true }).click()
  await expect(page.getByRole('status')).toContainText(`${seatName(seat)}. Kéo để nhìn quanh.`)
  await page.mouse.move(640, 300)
  const seated = await waitUntilStill(page)
  expect(seated.equals(overview)).toBe(false)

  // Ghế này quay sẵn 68 độ sang trái. Mỗi lần kéo quay thêm 42 độ, nên nếu tầm quay đầu tính từ
  // hướng sân khấu chứ không từ hướng ghế thì lần kéo thứ hai đã đứng yên.
  const lookLeft = async () => {
    await page.mouse.move(390, 300)
    await page.mouse.down()
    await page.mouse.move(890, 300, { steps: 4 })
    await page.mouse.up()
    return waitUntilStill(page)
  }
  const once = await lookLeft()
  const twice = await lookLeft()
  expect(once.equals(seated)).toBe(false)
  expect(twice.equals(once)).toBe(false)
  // Tới 100 độ so với hướng ghế thì cổ không quay thêm được nữa.
  const limit = await lookLeft()
  expect((await lookLeft()).equals(limit)).toBe(true)

  await page.mouse.move(5, 300)
  await page.keyboard.press('Escape')
  await expect.poll(async () => (await takeScene(page)).equals(overview)).toBe(true)
})
