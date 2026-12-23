import { getJson } from '../api'

/** Toạ độ tính bằng mét. Trục Y hướng lên, khán giả ở phía Z dương và nhìn về phía Z âm. */
export type Focus = { x: number; y: number; z: number; width: number; height: number }

/** Sân khấu: mép trước ở z = 0, trải về phía Z âm, cân giữa trục x = 0. */
export type StageSize = { width: number; depth: number; height: number }

/** Bậc sàn bên dưới một hàng ghế. `y` là độ cao mặt bậc. */
type TierBase = { section: string; row: string; y: number }

/** `frontZ` là mép phía màn hình. `leftX`, `rightX` là hai mép của khu ghế, không phải của phòng. */
export type StraightTier = TierBase & {
  shape: 'STRAIGHT'
  frontZ: number
  backZ: number
  leftX: number
  rightX: number
  aisles: { x: number; width: number }[]
}

/**
 * Bậc cong quanh điểm (0, 0). Góc tính bằng độ từ trục giữa, dương là bên phải khi ngồi nhìn lên
 * sân khấu. `aisles` là góc của đường giữa từng lối đi.
 */
export type ArcTier = TierBase & {
  shape: 'ARC'
  innerRadius: number
  outerRadius: number
  halfSweep: number
  aisles: number[]
  aisleWidth: number
}

export type Tier = StraightTier | ArcTier

/**
 * Tầm nhìn từ một ghế, do backend đo và chấm. Khoảng cách tính bằng mét, góc tính bằng độ.
 * `offAxisAngle` âm là lệch trái, `elevationAngle` dương là phải ngước lên.
 */
export type SeatView = {
  distance: number
  horizontalAngle: number
  offAxisAngle: number
  elevationAngle: number
  /** Tia nhìn vượt mắt người hàng trước bao nhiêu milimét. `null` là không có ai phía trước. */
  cValueMm: number | null
  /**
   * Điểm từng tiêu chí, từ 0 đến 100. Rạp phim chấm cỡ màn hình (`horizontalAngle`), concert chấm
   * khoảng cách. Tiêu chí không chấm là `null`.
   */
  scores: {
    distance: number | null
    horizontalAngle: number | null
    offAxisAngle: number
    elevationAngle: number
    cValueMm: number
  }
  /** Điểm tổng, từ 0 đến 100. */
  score: number
}

/**
 * `y` là độ cao sàn tại hàng ghế, không phải độ cao mắt. `yaw` (độ) là ghế quay sang trái bao nhiêu
 * so với nhìn thẳng về phía Z âm.
 */
export type Seat = {
  id: number
  section: string
  row: string
  number: number
  x: number
  y: number
  z: number
  yaw: number
  segment: number
  view: SeatView
}

/** Mẫu ghế của một khu: ghế rạp phim, ghế cố định trong nhà hát, ghế gấp của sân tự dựng. */
export type SeatType = 'ROCKER' | 'ARENA' | 'FOLDING'

/** Màu vải của từng mẫu ghế, dùng trên sơ đồ 2D. Sáng hơn vải thật một chút vì sơ đồ không có đèn. */
export const FABRIC_COLORS: Record<SeatType, string> = {
  ROCKER: '#c23349',
  ARENA: '#7450d0',
  FOLDING: '#3f78b8',
}

export type VenueLayout = {
  code: string
  name: string
  /** Tăng lên mỗi lần sơ đồ hay giá theo khu thay đổi. */
  revision: number
  type: 'CINEMA' | 'CONCERT'
  /** Sân ngoài trời thì không có tường và trần. */
  outdoor: boolean
  eyeHeight: number
  focus: Focus
  /** `null` nếu là rạp phim. */
  stage: StageSize | null
  sections: { code: string; seatType: SeatType }[]
  /** Điểm ghế được tính bằng bản công thức nào. */
  formulaVersion: string
  tiers: Tier[]
  seats: Seat[]
}

export const fetchVenueLayout = (code: string, signal?: AbortSignal) =>
  getJson<VenueLayout>(`/api/venues/${encodeURIComponent(code)}/layout`, signal)
