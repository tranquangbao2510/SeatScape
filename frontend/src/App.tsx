import { VenuePage } from './venue/VenuePage'

/** Tạm thời, tới khi có danh sách sự kiện ở T6. Chọn bằng địa chỉ, ví dụ `/?venue=concert-01`. */
const VENUES = [
  { code: 'cinema-01', label: 'Rạp phim' },
  { code: 'concert-01', label: 'Concert' },
]

export function App() {
  const requested = new URLSearchParams(window.location.search).get('venue')
  const current = VENUES.find(({ code }) => code === requested) ?? VENUES[0]!
  return (
    <>
      <nav className="venue-nav" aria-label="Khán phòng">
        {VENUES.map(({ code, label }) => (
          <a
            key={code}
            href={`/?venue=${code}`}
            aria-current={code === current.code ? 'page' : undefined}
          >
            {label}
          </a>
        ))}
      </nav>
      <VenuePage code={current.code} />
    </>
  )
}
