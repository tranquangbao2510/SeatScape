import type { Seat, VenueLayout } from '../venueLayout'

/**
 * Sơ đồ nhìn từ trên xuống, đơn vị là mét: `x` giữ nguyên, trục dọc của hình là `z`. Vì vậy sân
 * khấu ở trên cùng và ghế số 1 ở bên trái, giống lúc ngồi nhìn lên.
 */
export type Bounds = { left: number; top: number; width: number; height: number }
export type Label = { key: string; text: string; x: number; z: number; halfWidth: number }
/** Một hàng ghế, ghế xếp theo số tăng dần. */
export type MapRow = { key: string; section: string; name: string; seats: Seat[] }

const ROW_LABEL_GAP = 0.75
/** Từ ghế ngoài cùng tới mép chữ tên khu, chừa chỗ cho tên hàng ở giữa. */
const SECTION_LABEL_GAP = 1.3
/** Cỡ chữ tên khu, tính bằng mét. */
export const SECTION_FONT = 1.1
/** Một chữ cái rộng khoảng mấy phần cỡ chữ. Ước lượng dư, để tên khu không bị cắt. */
const CHARACTER_WIDTH = 0.62
const MARGIN = 1

/**
 * Các hàng từ sân khấu ra sau: từng khu một, trong khu thì từ hàng đầu tới hàng cuối. Thứ tự lấy từ
 * `tiers`, vì `seats` xếp khu theo bảng chữ cái.
 */
export function mapRows({ seats, tiers }: VenueLayout): MapRow[] {
  const keyOf = ({ section, row }: { section: string; row: string }) => `${section}/${row}`
  const seatsByRow = new Map<string, Seat[]>()
  for (const seat of seats) {
    const own = seatsByRow.get(keyOf(seat))
    if (own) own.push(seat)
    else seatsByRow.set(keyOf(seat), [seat])
  }
  return tiers.flatMap((tier) => {
    const key = keyOf(tier)
    const own = seatsByRow.get(key)
    return own ? [{ key, section: tier.section, name: tier.row, seats: own }] : []
  })
}

/** Đi từ ghế ra phía đầu hàng: `side` -1 là về phía ghế số 1, 1 là về phía ghế cuối. */
function beside(seat: Seat, side: -1 | 1, distance: number) {
  const yaw = (seat.yaw * Math.PI) / 180
  return {
    x: seat.x + side * distance * Math.cos(yaw),
    z: seat.z - side * distance * Math.sin(yaw),
  }
}

/** Tên hàng ở hai đầu mỗi hàng. */
export function rowLabels(rows: MapRow[]): Label[] {
  return rows.flatMap(({ key, name, seats }) => [
    { key: `${key}/1`, text: name, halfWidth: 0.4, ...beside(seats[0]!, -1, ROW_LABEL_GAP) },
    { key: `${key}/2`, text: name, halfWidth: 0.4, ...beside(seats.at(-1)!, 1, ROW_LABEL_GAP) },
  ])
}

/** Từ tâm ghế ra tới mép ghế và tên hàng bên cạnh (mét). */
const SEAT_REACH = 0.8

/** Tên khu ở hai bên khu, ngang hàng giữa. Phòng có một khu thì không cần. */
export function sectionLabels(rows: MapRow[]): Label[] {
  const sections = [...new Set(rows.map((row) => row.section))]
  if (sections.length === 1) return []
  return sections.flatMap((section) => {
    const own = rows.filter((row) => row.section === section)
    const { seats } = own[Math.floor(own.length / 2)]!
    const halfWidth = (section.length * SECTION_FONT * CHARACTER_WIDTH) / 2
    const label = (seat: Seat, side: -1 | 1) => {
      // Chữ luôn nằm ngang còn hàng ghế thì có thể xiên, nên chữ dài phải lùi xa hơn khi hàng ngang.
      const yaw = (seat.yaw * Math.PI) / 180
      const reach = halfWidth * Math.cos(yaw) + (SECTION_FONT / 2) * Math.abs(Math.sin(yaw))
      return { text: section, halfWidth, ...beside(seat, side, SECTION_LABEL_GAP + reach) }
    }
    const labels = [
      { key: `${section}/1`, ...label(seats[0]!, -1) },
      { key: `${section}/2`, ...label(seats.at(-1)!, 1) },
    ]
    // Hai khu đứng cạnh nhau thì tên ở phía giáp nhau đè lên ghế, chỉ giữ tên ở phía còn trống.
    const free = labels.filter((it) => !coversSeats(it, rows, section))
    return free.length > 0 ? free : labels.slice(0, 1)
  })
}

const coversSeats = ({ x, z, halfWidth }: Label, rows: MapRow[], section: string) =>
  rows.some(
    (row) =>
      row.section !== section &&
      row.seats.some(
        (seat) =>
          Math.abs(seat.x - x) < halfWidth + SEAT_REACH && Math.abs(seat.z - z) < SECTION_FONT,
      ),
  )

/** Sân khấu hoặc màn hình, vẽ thành một hình chữ nhật. */
export function frontArea({ stage, focus }: VenueLayout) {
  return stage
    ? { text: 'SÂN KHẤU', left: -stage.width / 2, top: -stage.depth, ...stage, height: stage.depth }
    : {
        text: 'MÀN HÌNH',
        left: focus.x - focus.width / 2,
        top: focus.z - 0.9,
        width: focus.width,
        height: 0.9,
      }
}

/** Khung vừa đủ chứa sân khấu, mọi ghế và mọi nhãn. */
export function mapBounds(layout: VenueLayout, labels: Label[]): Bounds {
  const front = frontArea(layout)
  const xs = [
    front.left,
    front.left + front.width,
    ...layout.seats.map(({ x }) => x),
    ...labels.flatMap(({ x, halfWidth }) => [x - halfWidth, x + halfWidth]),
  ]
  const zs = [
    ...[...layout.seats, ...labels].map(({ z }) => z),
    front.top,
    front.top + front.height,
  ]
  const left = Math.min(...xs) - MARGIN
  const top = Math.min(...zs) - MARGIN
  return {
    left,
    top,
    width: Math.max(...xs) + MARGIN - left,
    height: Math.max(...zs) + MARGIN - top,
  }
}
