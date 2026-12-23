import { useParams } from 'react-router'
import { LoadFailed } from '../LoadFailed'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { Venue } from '../venue/Venue'
import { fetchSession } from './events'

/** Chọn ghế cho một suất diễn. */
export function SessionPage() {
  const { id } = useParams<'id'>()
  const [data, retry] = useLoaded(fetchSession, id!)
  usePageTitle(data.kind === 'loaded' ? data.value.session.title : undefined)

  if (data.kind === 'loading') return <main className="notice">Đang tải khán phòng…</main>
  if (data.kind === 'failed') {
    return <LoadFailed what="suất diễn" error={data.error} onRetry={retry} />
  }
  const { session, layout, offers } = data.value
  return <Venue key={session.id} layout={layout} sale={{ session, offers }} />
}
