import { expect, test } from '@playwright/test'
import { loadEnv } from 'vite'

const env = loadEnv('development', '..', ['ADMIN_'])

test('quản trị xem thống kê, lọc theo sự kiện, bấm lùi là bỏ lọc', async ({ page }) => {
  test.skip(!env.ADMIN_EMAIL, 'Cần ADMIN_EMAIL và ADMIN_PASSWORD trong .env')
  await page.goto('/admin')
  await page.getByLabel('Email').fill(env.ADMIN_EMAIL!)
  await page.getByLabel('Mật khẩu').fill(env.ADMIN_PASSWORD!)
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
  await page.getByRole('link', { name: 'Thống kê bán vé' }).click()

  const sections = page.getByRole('region', { name: 'Khu bán chạy' })
  await expect(sections.getByRole('rowheader', { name: /^Sàn/ })).toBeVisible()
  await expect(sections.getByRole('rowheader', { name: /^Cả phòng/ })).toBeVisible()

  await page.getByRole('link', { name: 'Đêm Nhạc Sóng Ngầm' }).click()
  await expect(page.getByRole('heading', { name: 'Từng suất diễn' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Sự kiện' })).toHaveValue(/\d+/)
  await expect(sections.getByRole('rowheader')).toHaveCount(3)

  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Từng sự kiện' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Sự kiện' })).toHaveValue('')
})
