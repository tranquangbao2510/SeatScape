/** Toạ độ tính bằng mét. Trục Y hướng lên, khán giả ở phía Z dương và nhìn về phía Z âm. */
export type Focus = { x: number; y: number; z: number; width: number; height: number }

/** Bậc sàn bên dưới một hàng ghế. `frontZ` là mép phía màn hình, `y` là độ cao mặt bậc. */
export type Tier = {
  section: string
  row: string
  y: number
  frontZ: number
  backZ: number
  aisles: { x: number; width: number }[]
}

/**
 * Tầm nhìn từ một ghế, do backend đo và chấm. Khoảng cách tính bằng mét, góc tính bằng độ.
 * `offAxisAngle` âm là lệch trái, `elevationAngle` dương là phải ngước lên.
 */
export type SeatView = {
  distance: number
  horizontalAngle: number
  offAxisAngle: number
  elevationAngle: number
  /** Tia nhìn vượt mắt người hàng trước bao nhiêu milimét. Hàng đầu là `null`. */
  cValueMm: number | null
  /** Điểm từng tiêu chí, từ 0 đến 100. */
  scores: {
    horizontalAngle: number
    offAxisAngle: number
    elevationAngle: number
    cValueMm: number
  }
  /** Điểm tổng, từ 0 đến 100. */
  score: number
}

/** `y` là độ cao sàn tại hàng ghế, không phải độ cao mắt. */
export type Seat = {
  id: number
  section: string
  row: string
  number: number
  x: number
  y: number
  z: number
  segment: number
  view: SeatView
}

export type VenueLayout = {
  code: string
  name: string
  type: 'CINEMA'
  eyeHeight: number
  focus: Focus
  /** Điểm ghế được tính bằng bản công thức nào. */
  formulaVersion: string
  tiers: Tier[]
  seats: Seat[]
}

export async function fetchVenueLayout(code: string, signal?: AbortSignal): Promise<VenueLayout> {
  const response = await fetch(`/api/venues/${encodeURIComponent(code)}/layout`, { signal })
  if (!response.ok) throw new Error(`Venue layout failed with HTTP ${response.status}`)
  return (await response.json()) as VenueLayout
}
