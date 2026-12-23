import { useEffect, useState } from 'react'
import { fetchHealth, type Health } from './fetchHealth'

type State = { kind: 'loading' } | { kind: 'loaded'; health: Health } | { kind: 'unreachable' }

function message(state: State): string {
  if (state.kind === 'loading') return 'Đang kiểm tra kết nối…'
  if (state.kind === 'unreachable')
    return 'Không kết nối được tới máy chủ. Hãy kiểm tra mạng rồi tải lại.'
  if (state.health.status === 'DOWN')
    return 'Máy chủ đang chạy nhưng chưa lấy được dữ liệu. Hãy thử lại sau ít phút.'
  return 'Máy chủ đang chạy bình thường. Hãy tải lại.'
}

/** Kiểm tra một lần khi hiện ra, để biết lỗi nằm ở backend hay ở database. */
export function HealthStatus() {
  const [state, setState] = useState<State>({ kind: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    fetchHealth(controller.signal)
      .then((health) => setState({ kind: 'loaded', health }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ kind: 'unreachable' })
      })
    return () => controller.abort()
  }, [])

  return <p role="status">{message(state)}</p>
}
