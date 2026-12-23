import { useState } from 'react'
import nearView from './preview/san-c15.webp'
import middleView from './preview/tang-1-a20.webp'
import farView from './preview/tang-2-f3.webp'

/** Ảnh chụp từ chính cảnh 3D của app, ở Nhà hát Sóng Đêm. */
const VIEWS = [
  { seat: 'Sàn C15', place: 'Sàn, hàng C, ghế 15', image: nearView },
  { seat: 'Tầng 1 A20', place: 'Tầng 1, hàng A, ghế 20', image: middleView },
  { seat: 'Tầng 2 F3', place: 'Tầng 2, hàng F, ghế 3', image: farView },
]

/** Phần đầu trang chủ: cho thấy ngay là đổi ghế thì sân khấu trông khác đi ra sao. */
export function SeatPreview() {
  const [shown, setShown] = useState(0)
  return (
    <section className="hero">
      {VIEWS.map(({ seat, place, image }, i) => (
        // Để sẵn cả ba ảnh, bấm là đổi ngay chứ không chờ tải.
        <img
          key={seat}
          src={image}
          alt={`Sân khấu nhìn từ ${place}`}
          width={1600}
          height={900}
          hidden={i !== shown}
        />
      ))}
      <div className="hero-text">
        <h1>Ngồi thử rồi hãy mua vé</h1>
        <p>
          Chọn một ghế trong phòng 3D là thấy ngay sân khấu trông ra sao từ đúng chỗ đó, trước khi
          trả tiền.
        </p>
        <div className="hero-seats" role="group" aria-label="Xem thử góc nhìn ở Nhà hát Sóng Đêm">
          {VIEWS.map(({ seat }, i) => (
            <button key={seat} type="button" aria-pressed={i === shown} onClick={() => setShown(i)}>
              {seat}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
