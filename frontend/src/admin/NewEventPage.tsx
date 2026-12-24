import { Link, useNavigate } from 'react-router'
import { usePageTitle } from '../usePageTitle'
import { EventForm } from './EventForm'
import { createEvent } from './programme'

export function NewEventPage() {
  const navigate = useNavigate()
  usePageTitle('Tạo sự kiện')
  return (
    <main className="page narrow">
      <p>
        <Link to="/admin/events">Sự kiện và suất diễn</Link>
      </p>
      <h1>Tạo sự kiện</h1>
      <EventForm
        action="Tạo sự kiện"
        onSave={async (info) => {
          const { id } = await createEvent(info)
          // Bấm lùi thì về danh sách, không về lại ô trống để tạo trùng lần nữa.
          void navigate(`/admin/events/${id}`, { replace: true })
          return undefined
        }}
      />
    </main>
  )
}
