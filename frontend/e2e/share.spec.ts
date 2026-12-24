import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { waitUntilStill } from './scene'

test.use({
  viewport: { width: 1280, height: 720 },
  contextOptions: { reducedMotion: 'reduce' },
  permissions: ['clipboard-read', 'clipboard-write'],
})

/** Mở một suất phim mà test khác không đụng tới, rồi chọn ghế trên sơ đồ. */
async function pickSeats(page: Page, names: string[]) {
  await page.goto('/')
  await page.getByRole('link', { name: 'Tiệm Đồng Hồ Ngược' }).click()
  await page.getByRole('link', { name: /Từ/ }).nth(5).click()
  await page.getByRole('button', { name: 'Sơ đồ 2D' }).click()
  for (const name of names) {
    await page.getByRole('gridcell', { name: new RegExp(`^${name},`) }).focus()
    await page.keyboard.press('Space')
  }
}

async function copyLink(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Gửi bạn bè' }).click()
  await expect(page.getByRole('button', { name: 'Đã chép link' })).toBeVisible()
  return page.evaluate(() => navigator.clipboard.readText())
}

test('bạn bè mở link thì thấy đúng ghế, đúng hình người gửi đang thấy, và lùi được', async ({
  page,
  browser,
}) => {
  await pickSeats(page, ['Hàng D, ghế 3', 'Hàng D, ghế 4'])
  await page.getByRole('button', { name: 'Xem từ: Hàng D, ghế 4' }).click()
  await expect(page.locator('canvas')).toBeVisible()
  const sent = await waitUntilStill(page)
  const link = await copyLink(page)
  expect(new URL(link).search).toMatch(/^\?seats=\d+,\d+&view=\d+$/)

  const friend = await (
    await browser.newContext({
      viewport: { width: 1280, height: 720 },
      reducedMotion: 'reduce',
    })
  ).newPage()
  await friend.goto(link)
  await expect(friend.getByRole('status')).toHaveText(/^Hàng D, ghế 4\. Kéo để nhìn quanh\./)
  await expect(friend.locator('canvas')).toBeVisible()
  await expect(async () => {
    expect((await waitUntilStill(friend)).equals(sent)).toBe(true)
  }).toPass()

  // Sang ghế kia rồi bấm lùi: về toàn cảnh chứ không rời trang.
  await friend.getByRole('button', { name: 'Xem từ: Hàng D, ghế 3' }).click()
  // Máy bận thì trang ghi bước này vào lịch sử hơi trễ, lùi trước lúc đó là không có gì để lùi.
  await expect(friend).not.toHaveURL(/view=/)
  await friend.goBack()
  await expect(friend.getByRole('button', { name: 'Về toàn cảnh' })).toBeHidden()
  await expect(friend.getByText('Bạn bè gửi: D3, 4')).toBeVisible()
  await friend.reload()
  await expect(friend.getByText('Bạn bè gửi: D3, 4')).toBeVisible()
  await expect(friend.getByRole('button', { name: 'Về toàn cảnh' })).toBeHidden()

  await friend.getByRole('button', { name: 'Chọn 2 ghế' }).click()
  await expect(
    friend.getByRole('list', { name: 'Ghế đang chọn' }).getByRole('listitem'),
  ).toHaveText(['Xem từ D3×', 'Xem từ D4×'])
  await friend.context().close()
})

test('người gửi đã giữ ghế thì bạn bè vẫn ngồi thử được, đăng nhập xong vẫn còn ghế', async ({
  page,
  browser,
}) => {
  await page.goto('/register')
  await page.getByLabel('Email').fill(`e2e-${randomUUID()}@example.com`)
  await page.getByLabel('Mật khẩu').fill('mat-khau-thu')
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click()
  await expect(page).toHaveURL('/')
  await pickSeats(page, ['Hàng F, ghế 5'])
  await page.getByRole('button', { name: 'Giữ ghế' }).click()
  await expect(page.getByRole('button', { name: 'Thanh toán' })).toBeVisible()
  try {
    const link = await copyLink(page)
    expect(link).not.toContain('@')

    const friend = await (
      await browser.newContext({ viewport: { width: 360, height: 640 }, reducedMotion: 'reduce' })
    ).newPage()
    await friend.goto(link)
    await expect(friend.getByRole('alert')).toHaveText(
      'Ghế F5 đang có người giữ, có thể là chính người gửi link.',
    )
    await friend.getByRole('button', { name: 'Đóng' }).click()
    await friend.getByRole('button', { name: 'Xem từ: Hàng F, ghế 5, đang có người giữ' }).click()
    await expect(friend.getByRole('status')).toHaveText(/^Hàng F, ghế 5\. Kéo để nhìn quanh\./)
    await friend.getByRole('button', { name: 'Về toàn cảnh' }).click()

    await friend.getByRole('link', { name: 'Đăng nhập', exact: true }).click()
    await friend.getByRole('link', { name: 'Tạo tài khoản' }).click()
    await expect(friend.getByRole('heading', { name: 'Tạo tài khoản' })).toBeVisible()
    await friend.getByLabel('Email').fill(`e2e-${randomUUID()}@example.com`)
    await friend.getByLabel('Mật khẩu').fill('mat-khau-thu')
    await friend.getByRole('button', { name: 'Tạo tài khoản' }).click()
    await expect(friend.getByRole('group', { name: 'Ghế bạn bè gửi' })).toBeVisible()
    await friend.context().close()
  } finally {
    await page.getByRole('button', { name: 'Bỏ giữ' }).click()
    await expect(page.getByRole('button', { name: 'Giữ ghế' })).toBeVisible()
  }
})
