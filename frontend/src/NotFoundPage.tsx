import { Link } from 'react-router'
import { usePageTitle } from './usePageTitle'

export function NotFoundPage() {
  usePageTitle('Không có trang này')
  return (
    <main className="notice">
      <h1>Không có trang này</h1>
      <Link to="/">Về trang sự kiện</Link>
    </main>
  )
}
