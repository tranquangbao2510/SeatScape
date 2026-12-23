import { render } from '@testing-library/react'
import { vi } from 'vitest'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { AccountProvider } from './account/AccountProvider'
import { routes } from './routes'

/** Dùng trong test: mở app ở một địa chỉ, có đủ các trang để bấm link qua lại. */
export function openPage(path: string) {
  // jsdom chưa làm hàm này.
  vi.stubGlobal('scrollTo', () => {})
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(
    <AccountProvider>
      <RouterProvider router={router} />
    </AccountProvider>,
  )
  return router
}
