import { useState } from 'react'
import { useParams } from 'react-router'
import { LoadFailed } from '../LoadFailed'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { RoomLoading } from './RoomLoading'
import { Venue } from './Venue'
import { fetchVenueLayout, type VenueLayout } from './venueLayout'

/** Xem một khán phòng, không gắn với suất diễn nào. */
export function VenuePage() {
  const { code } = useParams<'code'>()
  const [layout, retry] = useLoaded(fetchVenueLayout, code!)
  usePageTitle(layout.kind === 'loaded' ? layout.value.name : undefined)

  if (layout.kind === 'loading') return <RoomLoading />
  if (layout.kind === 'failed') {
    return <LoadFailed what="khán phòng" error={layout.error} onRetry={retry} />
  }
  return <PreviewVenue key={layout.value.code} layout={layout.value} />
}

function PreviewVenue({ layout }: { layout: VenueLayout }) {
  const [selectedIds, setSelectedIds] = useState<readonly number[]>([])
  return <Venue layout={layout} selectedIds={selectedIds} onSelect={setSelectedIds} />
}
