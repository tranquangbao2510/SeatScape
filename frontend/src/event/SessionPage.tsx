import { useParams } from 'react-router'
import { LoadFailed } from '../LoadFailed'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { Venue } from '../venue/Venue'
import { fetchSession, type SessionData } from './events'
import { useSale } from './useSale'

/** Chọn ghế cho một suất diễn. */
export function SessionPage() {
  const { id } = useParams<'id'>()
  const [data, retry] = useLoaded(fetchSession, id!)
  usePageTitle(data.kind === 'loaded' ? data.value.session.title : undefined)

  if (data.kind === 'loading') return <main className="notice">Đang tải khán phòng…</main>
  if (data.kind === 'failed') {
    return <LoadFailed what="suất diễn" error={data.error} onRetry={retry} />
  }
  return <SessionVenue key={data.value.session.id} data={data.value} />
}

function SessionVenue({ data }: { data: SessionData }) {
  const sale = useSale(data)
  return (
    <Venue layout={data.layout} selectedIds={sale.selectedIds} onSelect={sale.select} sale={sale} />
  )
}
