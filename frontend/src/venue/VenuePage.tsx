import { useParams } from 'react-router'
import { LoadFailed } from '../LoadFailed'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { Venue } from './Venue'
import { fetchVenueLayout } from './venueLayout'

/** Xem một khán phòng, không gắn với suất diễn nào. */
export function VenuePage() {
  const { code } = useParams<'code'>()
  const [layout, retry] = useLoaded(fetchVenueLayout, code!)
  usePageTitle(layout.kind === 'loaded' ? layout.value.name : undefined)

  if (layout.kind === 'loading') return <main className="notice">Đang tải khán phòng…</main>
  if (layout.kind === 'failed') {
    return <LoadFailed what="khán phòng" error={layout.error} onRetry={retry} />
  }
  return <Venue key={layout.value.code} layout={layout.value} />
}
