import { useState } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { AccountProvider } from './account/AccountProvider'
import { routes } from './routes'

export function App() {
  const [router] = useState(() => createBrowserRouter(routes))
  return (
    <AccountProvider>
      <RouterProvider router={router} />
    </AccountProvider>
  )
}
