import { expect, test } from '@playwright/test'

test('trang chủ gọi được backend và database', async ({ page }) => {
  await page.goto('/')

  await expect(page.getByRole('status')).toContainText('Backend và database đang chạy')
})
