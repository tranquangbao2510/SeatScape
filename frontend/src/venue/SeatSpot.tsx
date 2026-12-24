import { frontArea, mapBounds } from './map/mapGeometry'
import type { Seat, VenueLayout } from './venueLayout'

/** Sơ đồ nhỏ chỉ để thấy ghế nằm ở đâu trong phòng, dùng khi máy không vẽ được 3D. */
export function SeatSpot({ layout, seat }: { layout: VenueLayout; seat: Seat }) {
  const { left, top, width, height } = mapBounds(layout, [])
  const front = frontArea(layout)
  return (
    <svg className="seat-spot" viewBox={`${left} ${top} ${width} ${height}`} aria-hidden="true">
      <rect x={front.left} y={front.top} width={front.width} height={front.height} rx={0.2} />
      {/* Mỗi ghế là một nét dài 0 mét, đầu nét tròn nên thành một chấm. */}
      <path d={layout.seats.map(({ x, z }) => `M${x} ${z}h0`).join('')} />
      <circle cx={seat.x} cy={seat.z} r={width / 45} />
    </svg>
  )
}
