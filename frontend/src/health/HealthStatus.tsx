import { useEffect, useState } from 'react'
import { fetchHealth, type Health } from './fetchHealth'

type State = { kind: 'loading' } | { kind: 'loaded'; health: Health } | { kind: 'unreachable' }

function message(state: State): string {
  if (state.kind === 'loading') return 'Đang kiểm tra kết nối…'
  if (state.kind === 'unreachable') return '✗ Không gọi được backend'
  if (state.health.status === 'DOWN') return '✗ Backend chạy nhưng không hỏi được database'
  return `✓ Backend và database đang chạy (database phiên bản ${state.health.schemaVersion})`
}

export function HealthStatus() {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchHealth(controller.signal)
      .then((health) => setState({ kind: 'loaded', health }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ kind: 'unreachable' })
      })
    return () => controller.abort()
  }, [attempt])

  function retry() {
    setState({ kind: 'loading' })
    setAttempt((n) => n + 1)
  }

  return (
    <section>
      <p role="status">{message(state)}</p>
      <button type="button" onClick={retry}>
        Kiểm tra lại
      </button>
    </section>
  )
}
