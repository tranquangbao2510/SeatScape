import { Html } from '@react-three/drei'
import type { Seat } from '../venueLayout'
import { markerGroups } from './markerGroups'

/** Cao hơn tựa đầu một chút. */
const MARKER_HEIGHT = 1.3

/** Nhãn mã ghế trên đầu ghế đang chọn, để không phải phân biệt chỉ bằng màu. */
export function SeatMarkers({ seats }: { seats: Seat[] }) {
  return markerGroups(seats).map(({ key, text, x, y, z }) => (
    <Html
      key={key}
      position={[x, y + MARKER_HEIGHT, z]}
      zIndexRange={[1, 0]}
      // Nhãn không được cản cú bấm vào ghế phía sau nó.
      style={{ pointerEvents: 'none' }}
    >
      <span className="seat-marker">{text}</span>
    </Html>
  ))
}
