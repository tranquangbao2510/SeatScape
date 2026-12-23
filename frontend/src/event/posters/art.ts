import type { ComponentType } from 'react'
import { CityNight } from './CityNight'
import { ClockShop } from './ClockShop'
import { CloudStation } from './CloudStation'
import { RiverNight } from './RiverNight'
import { SeatRows } from './SeatRows'
import { UnderWaves } from './UnderWaves'

/** `deep` là màu nền tối của trang sự kiện và của tấm vé, chữ trắng đọc được trên màu này. */
export type EventArt = { Picture: ComponentType; deep: string }

/** Tranh vẽ riêng cho các sự kiện mẫu. Đổi tên sự kiện thì sửa tên ở đây. */
const ART: Record<string, EventArt> = {
  'Tiệm Đồng Hồ Ngược': { Picture: ClockShop, deep: '#123c36' },
  'Trạm Cuối Trên Mây': { Picture: CloudStation, deep: '#4b2146' },
  'Đêm Gió Bến Sông': { Picture: RiverNight, deep: '#0f3d4f' },
  'Đêm Nhạc Sóng Ngầm': { Picture: UnderWaves, deep: '#33155f' },
  'Thành Phố Không Ngủ': { Picture: CityNight, deep: '#26305f' },
}

/** Sự kiện chưa có tranh riêng thì dùng hình hàng ghế. */
export const artOf = (title: string): EventArt =>
  ART[title] ?? { Picture: SeatRows, deep: '#2b2e4a' }
