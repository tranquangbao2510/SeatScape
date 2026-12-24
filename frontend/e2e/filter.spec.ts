import { expect, test } from '@playwright/test'

test('điện thoại: lọc còn ít sự kiện thì bộ lọc đứng yên, xem rồi bấm lùi vẫn còn bộ lọc', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto('/')
  const cards = page.locator('.event-card')
  const search = page.getByRole('searchbox', { name: 'Tên sự kiện' })
  await expect(page.getByRole('link', { name: 'Đêm Gió Bến Sông' })).toBeVisible()
  const total = await cards.count()

  // Trang mới mở thì khối này còn đang trượt lên vài pixel, đo lúc đó là đo nhầm.
  await page
    .locator('.home-events')
    .evaluate((it) =>
      Promise.all(it.getAnimations({ subtree: true }).map((animation) => animation.finished)),
    )
  // Cuộn cho bộ lọc nằm sát mép trên, chỗ dễ bị kéo ngược lại nhất khi trang ngắn đi.
  await search.evaluate((it) => window.scrollBy(0, it.getBoundingClientRect().top - 60))
  const top = async () => (await search.boundingBox())!.y
  const before = await top()

  await search.pressSequentially('dem gio')
  await expect(cards).toHaveCount(1)
  await expect(search).toHaveValue('dem gio')
  expect(Math.abs((await top()) - before)).toBeLessThan(1)

  await page.getByRole('link', { name: 'Đêm Gió Bến Sông' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Đêm Gió Bến Sông' })).toBeVisible()
  await page.goBack()
  await expect(cards).toHaveCount(1)
  await expect(search).toHaveValue('dem gio')

  await page.getByRole('button', { name: 'Bỏ lọc' }).click()
  await expect(cards).toHaveCount(total)
  await expect(search).toHaveValue('')
  await expect(page).toHaveURL('/')
})
