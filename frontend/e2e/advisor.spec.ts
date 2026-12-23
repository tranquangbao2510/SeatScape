import { expect, test, type Page } from '@playwright/test'

test.use({
  viewport: { width: 1280, height: 720 },
  contextOptions: { reducedMotion: 'reduce' },
})

async function openConcertSession(page: Page) {
  await page.goto('/')
  await page.getByRole('link', { name: 'Đêm Nhạc Sóng Ngầm' }).click()
  await page.getByRole('link', { name: /20:00/ }).last().click()
  await page.getByRole('button', { name: 'Tư vấn ghế' }).click()
}

test('tìm bằng bộ lọc rồi bấm gợi ý: chọn cả nhóm ghế và bay tới ghế', async ({ page }) => {
  // Có AI hay không thì bộ lọc cũng phải dùng được.
  await page.route('**/api/advisor', (route) => route.fulfill({ json: { understandsText: false } }))
  const asked = page.waitForResponse('**/api/advisor')
  await openConcertSession(page)
  await asked
  const dialog = page.getByRole('dialog', { name: 'Tư vấn ghế' })
  await expect(dialog.getByLabel('Bạn muốn ngồi sao?')).toHaveCount(0)

  await dialog.getByLabel('Số người').fill('4')
  await dialog.getByLabel(/^Ngân sách \(/).fill('1000000')
  await dialog.getByLabel('Cả nhóm').check()
  await dialog.getByRole('button', { name: 'Tìm ghế' }).click()
  // Ghế rẻ nhất 450.000 đồng.
  await dialog.getByRole('button', { name: /^Nâng lên 1\.800\.000/ }).click()

  const pick = dialog.getByRole('button', { name: /^Xem chỗ này/ }).first()
  await expect(pick).toBeInViewport()
  await expect(dialog.getByRole('button', { name: 'Đóng' })).toBeInViewport()
  await pick.click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText(/Đang chọn 4 ghế: 1\.800\.000\s₫/)).toBeVisible()
  await expect(page.getByRole('button', { name: /^Xem từ: .*/, pressed: true })).toHaveCount(1)

  // Mở lại thì gợi ý còn nguyên. Esc chỉ đóng hộp, không làm người đang ngồi thử đứng dậy.
  await page.getByRole('button', { name: 'Tư vấn ghế' }).click()
  await expect(pick).toBeVisible()
  // Bấm vào chữ thì không còn nút nào trong hộp đang được chọn.
  await dialog.getByRole('heading', { name: 'Tư vấn ghế' }).click()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Tư vấn ghế' })).toBeFocused()
  await expect(page.getByRole('button', { name: 'Về toàn cảnh (Esc)' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Về góc ban đầu' })).toBeVisible()
})

test('gõ một câu, dùng AI giả để không tốn lượt', async ({ page }) => {
  await page.route('**/api/advisor', (route) => route.fulfill({ json: { understandsText: true } }))
  await page.route('**/api/advisor/parse', (route) =>
    route.fulfill({
      json: {
        partySize: 3,
        budget: 900_000,
        budgetScope: 'UNKNOWN',
        mustSitTogether: true,
        distancePreference: 'MEDIUM',
        priorities: ['CENTER'],
      },
    }),
  )
  await openConcertSession(page)
  const dialog = page.getByRole('dialog', { name: 'Tư vấn ghế' })
  await dialog.getByLabel('Bạn muốn ngồi sao?').fill('3 đứa, 900k, ngồi giữa giữa')
  await dialog.getByRole('button', { name: 'Tìm theo câu này' }).click()

  await expect(dialog.getByText('Số tiền này là cho cả nhóm hay cho mỗi vé?')).toBeInViewport()
  await dialog.getByLabel('Mỗi vé').check()
  await dialog.getByRole('button', { name: 'Tìm ghế' }).click()
  await expect(dialog.getByRole('heading', { name: /^Hợp ý nhất/ })).toBeInViewport()
  await expect(dialog.getByRole('listitem')).toHaveCount(3)
})
