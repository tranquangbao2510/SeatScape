import { lazy, Suspense, useEffect, useState } from 'react'
import { APP_NAME } from '../config'
import { HealthStatus } from '../health/HealthStatus'
import { hasWebGL } from './hasWebGL'
import { fetchVenueLayout, type VenueLayout } from './venueLayout'

// Three.js nặng, nên chỉ tải khi thật sự cần vẽ.
const VenueScene = lazy(() => import('./scene/VenueScene'))

type State = { kind: 'loading' } | { kind: 'loaded'; layout: VenueLayout } | { kind: 'failed' }

function summary({ seats, tiers }: VenueLayout): string {
  const first = tiers[0]?.row
  const last = tiers.at(-1)?.row
  return `${seats.length} ghế, ${tiers.length} hàng từ ${first} đến ${last}`
}

export function VenuePage({ code }: { code: string }) {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [overviewRequests, setOverviewRequests] = useState(0)
  const [canDraw3D] = useState(hasWebGL)

  useEffect(() => {
    const controller = new AbortController()
    fetchVenueLayout(code, controller.signal)
      .then((layout) => setState({ kind: 'loaded', layout }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ kind: 'failed' })
      })
    return () => controller.abort()
  }, [code, attempt])

  function retry() {
    setState({ kind: 'loading' })
    setAttempt((n) => n + 1)
  }

  if (state.kind === 'loading') return <main className="notice">Đang tải phòng chiếu…</main>

  if (state.kind === 'failed') {
    return (
      <main className="notice">
        <h1>Không tải được phòng chiếu</h1>
        <HealthStatus />
        <button type="button" onClick={retry}>
          Tải lại
        </button>
      </main>
    )
  }

  const { layout } = state
  return (
    <main className="venue">
      {canDraw3D ? (
        <div className="venue-scene" role="img" aria-label={`Mô hình 3D của ${layout.name}`}>
          <Suspense fallback={<p className="notice">Đang dựng phòng 3D…</p>}>
            <VenueScene layout={layout} overviewRequests={overviewRequests} />
          </Suspense>
        </div>
      ) : (
        <p className="notice">
          Trình duyệt này không vẽ được 3D. Hãy bật tăng tốc phần cứng hoặc dùng trình duyệt khác.
        </p>
      )}
      <header className="venue-header">
        <p>{APP_NAME}</p>
        <h1>{layout.name}</h1>
        <p>{summary(layout)}</p>
      </header>
      {canDraw3D && (
        <footer className="venue-footer">
          <p>Kéo để xoay. Lăn chuột hoặc chụm hai ngón để phóng to, thu nhỏ.</p>
          <button type="button" onClick={() => setOverviewRequests((n) => n + 1)}>
            Về góc ban đầu
          </button>
        </footer>
      )}
    </main>
  )
}
