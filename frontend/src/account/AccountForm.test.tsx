import { fireEvent, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { openPage } from '../openPage'

test('nhập sai quá nhiều lần thì nói phải chờ bao lâu', async () => {
  vi.stubGlobal('fetch', async (path: string) =>
    path === '/api/auth/login'
      ? Response.json({ status: 429 }, { status: 429, headers: { 'Retry-After': '841' } })
      : Response.json({ user: null }),
  )
  openPage('/login')

  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'a@example.com' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'sai' } })
  fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Đã nhập sai mật khẩu quá nhiều lần. Hãy thử lại sau 15 phút.',
  )
  // Chờ xong thì bấm lại được ngay.
  expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeEnabled()
})

test('tạo quá nhiều tài khoản thì không nói nhầm là sai mật khẩu', async () => {
  vi.stubGlobal('fetch', async (path: string) =>
    path === '/api/auth/register'
      ? Response.json({ status: 429 }, { status: 429, headers: { 'Retry-After': '841' } })
      : Response.json({ user: null }),
  )
  openPage('/register')

  fireEvent.change(await screen.findByLabelText('Email'), { target: { value: 'a@example.com' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'mat-khau-thu' } })
  fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Có quá nhiều tài khoản vừa được tạo từ mạng này. Hãy thử lại sau 15 phút.',
  )
})
