import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { LoadFailed } from '../LoadFailed'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { RoomLoading } from '../venue/RoomLoading'
import { Venue } from '../venue/Venue'
import { fetchSession, type SessionData } from './events'
import { useSale } from './useSale'

const CHANGED = 'Ban tổ chức vừa đổi sơ đồ hoặc giá vé. Hãy xem lại các ghế đang chọn.'

/** Chọn ghế cho một suất diễn. */
export function SessionPage() {
  const { id } = useParams<'id'>()
  const [data, retry] = useLoaded(fetchSession, id!)
  /** Suất vừa phải tải lại vì sơ đồ đổi. */
  const [changedId, setChangedId] = useState<string>()
  const reload = useCallback(() => {
    setChangedId(id)
    retry()
  }, [id, retry])
  usePageTitle(data.kind === 'loaded' ? data.value.session.title : undefined)

  if (data.kind === 'loading') return <RoomLoading />
  if (data.kind === 'failed') {
    return <LoadFailed what="suất diễn" error={data.error} onRetry={retry} />
  }
  return (
    <SessionVenue
      key={data.value.session.id}
      data={data.value}
      notice={changedId === id ? CHANGED : null}
      onOutdated={reload}
    />
  )
}

type Props = { data: SessionData; notice: string | null; onOutdated: () => void }

function SessionVenue({ data, notice, onOutdated }: Props) {
  const sale = useSale(data, notice)
  const { isOutdated } = sale
  useEffect(() => {
    if (isOutdated) onOutdated()
  }, [isOutdated, onOutdated])
  return (
    <Venue layout={data.layout} selectedIds={sale.selectedIds} onSelect={sale.select} sale={sale} />
  )
}
