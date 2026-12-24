import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Account } from '../account/account'
import { openPage } from '../openPage'
import type { StaffMember } from './staff'

let account: Account | null
let staff: StaffMember[]
/** Backend từ chối lần cấp quyền tiếp theo bằng mã lỗi này. */
let refusal: number | null

beforeEach(() => {
  account = { email: 'admin@example.com', role: 'ADMIN' }
  staff = [{ id: 4, email: 'chi@example.com' }]
  refusal = null
  document.cookie = 'XSRF-TOKEN=ma-csrf'
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    if (path === '/api/auth/me') return Response.json({ user: account })
    if (path === '/api/admin/staff/4' && init?.method === 'DELETE') staff = []
    else if (path !== '/api/admin/staff') return new Response(null, { status: 404 })
    if (init?.method === 'POST') {
      if (refusal) return Response.json({}, { status: refusal })
      const { email } = JSON.parse(init.body as string) as { email: string }
      staff = [{ id: 9, email }, ...staff]
    }
    return Response.json(staff)
  })
})

async function grant(email: string) {
  fireEvent.change(await screen.findByLabelText(/^Email/), { target: { value: email } })
  fireEvent.click(screen.getByRole('button', { name: 'Cấp quyền' }))
}

test('cấp quyền rồi gỡ quyền, danh sách đổi theo', async () => {
  openPage('/admin/staff')
  await grant(' binh@example.com ')
  expect(await screen.findByRole('status')).toHaveTextContent('phải đăng nhập lại')
  expect(within(screen.getByRole('list')).getByText('binh@example.com')).toBeInTheDocument()
  expect(screen.getByLabelText(/^Email/)).toHaveValue('')

  fireEvent.click(screen.getByRole('button', { name: 'Gỡ quyền của chi@example.com' }))
  await waitFor(() =>
    expect(screen.getByRole('status')).toHaveTextContent('Đã gỡ quyền của chi@example.com.'),
  )
  expect(screen.getByRole('heading', { name: 'Đang có quyền' })).toHaveFocus()
})

test.each([
  [404, /^Chưa có tài khoản nào dùng email này/],
  [409, /^Đây là tài khoản quản trị/],
  [400, /^Email này chưa đúng/],
  [502, /^Không gọi được máy chủ/],
])('bị từ chối với mã %i thì nói vì sao, giữ nguyên email đã gõ', async (status, reason) => {
  refusal = status
  openPage('/admin/staff')
  await grant('binh@example.com')
  expect(await screen.findByRole('alert')).toHaveTextContent(reason)
  expect(screen.getByLabelText(/^Email/)).toHaveValue('binh@example.com')
})

test('chưa gõ email thì nhắc, không gọi backend', async () => {
  refusal = 500
  openPage('/admin/staff')
  await grant('  ')
  expect(await screen.findByRole('alert')).toHaveTextContent('Nhập email của nhân viên.')
})

test('phiên của quản trị hết hạn thì đưa tới trang đăng nhập', async () => {
  refusal = 401
  openPage('/admin/staff')
  await grant('binh@example.com')
  expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument()
})

test('nhân viên thấy đường tới trang soát vé, không thấy trang quản trị', async () => {
  account = { email: 'binh@example.com', role: 'STAFF' }
  openPage('/account')
  expect(await screen.findByRole('link', { name: 'Soát vé' })).toHaveAttribute(
    'href',
    '/admin/check-in',
  )
  expect(screen.queryByRole('link', { name: 'Trang quản trị' })).not.toBeInTheDocument()
})
