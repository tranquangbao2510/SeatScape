import { useState } from 'react'
import { LoadFailed } from '../LoadFailed'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { fetchVenueLayout, type VenueLayout } from '../venue/venueLayout'
import { ROOMS } from './plan'
import { loadRuns, saveRun, type Run } from './runs'
import { StudyHome } from './StudyHome'
import { StudySession } from './StudySession'

const fetchLayouts = (_: null, signal: AbortSignal) =>
  Promise.all([
    fetchVenueLayout(ROOMS[1].venue, signal),
    fetchVenueLayout(ROOMS[2].venue, signal),
  ] as const)

export type Layouts = readonly [VenueLayout, VenueLayout]

/** Đo thời gian chọn ghế ở 3D so với 2D. Cách làm và lý do: khao-sat/ke-hoach.md mục 3. */
export function StudyPage() {
  const [layouts, retry] = useLoaded(fetchLayouts, null)
  const [stored] = useState(readAll)
  usePageTitle('Đo thời gian chọn ghế')

  if (layouts.kind === 'loading') {
    return (
      <main className="study-screen" aria-busy="true">
        <p>Đang tải khán phòng…</p>
      </main>
    )
  }
  if (layouts.kind === 'failed') {
    return <LoadFailed what="khán phòng" error={layouts.error} onRetry={retry} />
  }
  if (!stored) {
    return (
      <main className="study-screen">
        <h1>Không đọc được số liệu đã lưu</h1>
        <p>
          Trình duyệt đang chặn lưu trữ, hoặc số liệu cũ bị hỏng. Đừng đo tiếp bằng trình duyệt này.
        </p>
      </main>
    )
  }
  return <Study layouts={layouts.value} stored={stored} />
}

type Stored = { real: Run[]; trials: Run[] }

function readAll(): Stored | null {
  try {
    return { real: loadRuns(false), trials: loadRuns(true) }
  } catch {
    return null
  }
}

function Study({ layouts, stored }: { layouts: Layouts; stored: Stored }) {
  const [runs, setRuns] = useState(stored)
  const [current, setCurrent] = useState<Run | null>(null)
  /** Không ghi được vào trình duyệt, nên số liệu chỉ còn trong trang đang mở. */
  const [isUnsaved, setIsUnsaved] = useState(false)

  function save(run: Run) {
    const key = run.isTrial ? 'trials' : 'real'
    setRuns((old) => {
      const others = old[key].filter(({ id }) => id !== run.id)
      return { ...old, [key]: [...others, run] }
    })
    try {
      saveRun(run)
      setIsUnsaved(false)
    } catch {
      setIsUnsaved(true)
    }
  }

  if (current) {
    return (
      <StudySession
        key={current.id}
        run={current}
        layouts={layouts}
        onSave={save}
        onLeave={() => setCurrent(null)}
      />
    )
  }
  return (
    <StudyHome
      {...runs}
      layouts={layouts}
      isUnsaved={isUnsaved}
      onStart={setCurrent}
      onDeleteTrials={() => setRuns((old) => ({ ...old, trials: [] }))}
    />
  )
}
