import { Html } from '@react-three/drei'
import { seatCode } from '../seatSelection'
import type { Seat } from '../venueLayout'

/** Cao hơn tựa đầu một chút. */
const MARKER_HEIGHT = 1.3

/** Nhãn mã ghế trên đầu ghế đang chọn, để không phải phân biệt chỉ bằng màu. */
export function SeatMarkers({ seats }: { seats: Seat[] }) {
  return seats.map((seat) => (
    <Html
      key={seat.id}
      position={[seat.x, seat.y + MARKER_HEIGHT, seat.z]}
      zIndexRange={[1, 0]}
      // Nhãn không được cản cú bấm vào ghế phía sau nó.
      style={{ pointerEvents: 'none' }}
    >
      <span className="seat-marker">{seatCode(seat)}</span>
    </Html>
  ))
}
