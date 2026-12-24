import { expect, test } from '@playwright/test'

/** API chậm thì các trang vẫn phải đứng yên lúc dữ liệu về, và chỉ có một màn chờ. */
for (const path of ['/', '/?type=MOVIE', '/events/1', '/sessions/1']) {
  test(`mạng chậm, mở ${path}: trang không nhảy`, async ({ page }) => {
    await page.addInitScript(() => {
      const total = window as typeof window & { shift: number }
      total.shift = 0
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          total.shift += (entry as PerformanceEntry & { value: number }).value
        }
      }).observe({ type: 'layout-shift', buffered: true })
    })
    await page.route('**/api/**', async (route) => {
      await new Promise((done) => setTimeout(done, 600))
      await route.continue()
    })
    await page.goto(path)
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(1)
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Đăng nhập' })).toBeVisible()
    // Dưới 0,1 là mức tốt theo web.dev/articles/cls. Ở đây đo được 0.
    const shift = () => page.evaluate(() => (window as typeof window & { shift: number }).shift)
    expect(await shift()).toBeLessThan(0.01)
  })
}
