import { Html } from '@react-three/drei'
import type { Seat } from '../venueLayout'
import { markerGroups } from './markerGroups'

/** Cao hơn tựa đầu một chút. */
const MARKER_HEIGHT = 1.3

/** Nhãn mã ghế trên đầu ghế đang chọn hoặc ghế bạn bè gửi, để không phải phân biệt chỉ bằng màu. */
export function SeatMarkers({ seats, isShared = false }: { seats: Seat[]; isShared?: boolean }) {
  return markerGroups(seats).map(({ key, text, x, y, z }) => (
    <Html
      key={key}
      position={[x, y + MARKER_HEIGHT, z]}
      zIndexRange={[1, 0]}
      // Nhãn không được cản cú bấm vào ghế phía sau nó.
      style={{ pointerEvents: 'none' }}
    >
      <span className={isShared ? 'seat-marker is-shared' : 'seat-marker'}>
        {isShared ? `Bạn bè gửi: ${text}` : text}
      </span>
    </Html>
  ))
}
