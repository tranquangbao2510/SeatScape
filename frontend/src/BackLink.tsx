import type { MouseEvent, ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import type { CameFrom } from './cameFrom'

type Props = { to: string; className?: string; children: ReactNode }

/**
 * Link về trang ngay trước trang này. Lùi thật chứ không mở thêm trang đó lần nữa, để sau đó nút lùi của
 * trình duyệt không đứng yên một nhịp. Vào thẳng trang này thì không có gì để lùi, nên là link thường.
 */
export function BackLink({ to, className, children }: Props) {
  const state = useLocation().state as CameFrom | null
  const navigate = useNavigate()

  function goBack(event: MouseEvent) {
    const opensNewTab = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
    if (!state?.isPrevious || opensNewTab) return
    event.preventDefault()
    void navigate(-1)
  }

  return (
    <Link to={to} className={className} replace onClick={goBack}>
      {children}
    </Link>
  )
}
