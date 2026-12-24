import { useCallback, useEffect, useState } from 'react'
import { useLocation, useParams } from 'react-router'
import { LoadFailed } from '../LoadFailed'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { RoomLoading } from '../venue/RoomLoading'
import { seatCode } from '../venue/seatSelection'
import { Venue } from '../venue/Venue'
import { visitSession, type SessionData } from './events'
import { QueuePage } from './QueuePage'
import { SessionCancelled } from './SessionCancelled'
import { keepKnown, linkNotice, readSeatLink } from './seatLink'
import { useSale } from './useSale'

const CHANGED =
  'Ban tổ chức vừa đổi sơ đồ, giá vé, giờ diễn hoặc giờ mở bán. Hãy xem lại các ghế đang chọn.'

/** Chọn ghế cho một suất diễn. */
export function SessionPage() {
  const { id } = useParams<'id'>()
  const { search } = useLocation()
  const [visit, retry] = useLoaded(visitSession, id!)
  /** Suất vừa phải tải lại vì ban tổ chức sửa. */
  const [changedId, setChangedId] = useState<string>()
  /** Suất có hàng chờ mà lượt chọn ghế vừa hết. */
  const [overId, setOverId] = useState<string>()
  /** Tới lượt lúc đang xem tab khác. */
  const [isCalled, setIsCalled] = useState(false)
  const reload = useCallback(() => {
    setChangedId(id)
    retry()
  }, [id, retry])
  const goOut = useCallback(
    (isOver: boolean) => {
      setOverId(isOver ? id : undefined)
      retry()
    },
    [id, retry],
  )

  useEffect(() => {
    if (!isCalled) return
    const see = () => {
      if (!document.hidden) setIsCalled(false)
    }
    document.addEventListener('visibilitychange', see)
    return () => document.removeEventListener('visibilitychange', see)
  }, [isCalled])

  const title = visit.kind === 'loaded' ? visit.value.session.title : undefined
  usePageTitle(isCalled ? 'Tới lượt bạn!' : title)

  if (visit.kind === 'loading') return <RoomLoading />
  if (visit.kind === 'failed') {
    return <LoadFailed what="suất diễn" error={visit.error} onRetry={retry} />
  }
  const { session, data } = visit.value
  if (session.cancelReason !== null) return <SessionCancelled session={session} />
  if (!data) {
    return (
      <>
        <QueuePage
          key={session.id}
          session={session}
          isOver={overId === id}
          onRejoin={() => setOverId(undefined)}
          onEnter={() => {
            setIsCalled(document.hidden)
            retry()
          }}
        />
        {readSeatLink(search).seatIds.length > 0 && (
          <p className="link-waiting">
            Bạn bè gửi cho bạn vài ghế của suất này. Tới lượt là thấy ngay.
          </p>
        )}
      </>
    )
  }
  return (
    <SessionVenue
      key={session.id}
      data={data}
      notice={changedId === id ? CHANGED : null}
      onOutdated={reload}
      onOut={goOut}
    />
  )
}

type Props = {
  data: SessionData
  notice: string | null
  onOutdated: () => void
  /** Suất có hàng chờ và không được ở lại nữa. `isOver` là vì hết lượt, không thì vì vừa có hàng chờ. */
  onOut: (isOver: boolean) => void
}

function SessionVenue({ data, notice, onOutdated, onOut }: Props) {
  const { search } = useLocation()
  const [link] = useState(() => {
    const link = readSeatLink(search)
    const nameOf = (id: number) => seatCode(data.layout.seats.find((seat) => seat.id === id)!)
    return { ...keepKnown(link, data), notice: linkNotice(link, data, nameOf) }
  })
  const sale = useSale(data, notice ?? link.notice, onOut)
  const { isOutdated } = sale
  useEffect(() => {
    if (isOutdated) onOutdated()
  }, [isOutdated, onOutdated])
  return (
    <Venue
      layout={data.layout}
      selectedIds={sale.selectedIds}
      onSelect={sale.select}
      sale={sale}
      link={link}
    />
  )
}
