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
}

export type VenueLayout = {
  code: string
  name: string
  type: 'CINEMA'
  eyeHeight: number
  focus: Focus
  tiers: Tier[]
  seats: Seat[]
}

export async function fetchVenueLayout(code: string, signal?: AbortSignal): Promise<VenueLayout> {
  const response = await fetch(`/api/venues/${encodeURIComponent(code)}/layout`, { signal })
  if (!response.ok) throw new Error(`Venue layout failed with HTTP ${response.status}`)
  return (await response.json()) as VenueLayout
}
