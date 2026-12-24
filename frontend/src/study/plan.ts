import type { ViewMode } from '../venue/viewMode'
import type { Seat } from '../venue/venueLayout'

/*
 * Kịch bản đo thời gian chọn ghế ở 3D so với 2D. Phải khớp với khao-sat/ke-hoach.md mục 3, vốn được chốt
 * trước khi có dữ liệu. Đổi gì ở đây thì ghi vào mục 6 của file đó.
 */

/** Quá chừng này giây thì dừng và ghi là không đạt. */
export const LIMIT = 180
/** Mỗi lượt được bấm thử chừng này giây trước khi làm. */
export const PRACTICE_SECONDS = 60

export type TaskNumber = 1 | 2
export type Turn = { mode: ViewMode; set: 'A' | 'B' }
export type Group = 1 | 2 | 3 | 4

/** Ai làm cách nào trước, với bộ đề nào. */
export const GROUPS: Record<Group, readonly [Turn, Turn]> = {
  1: [
    { mode: '3d', set: 'A' },
    { mode: '2d', set: 'B' },
  ],
  2: [
    { mode: '2d', set: 'A' },
    { mode: '3d', set: 'B' },
  ],
  3: [
    { mode: '3d', set: 'B' },
    { mode: '2d', set: 'A' },
  ],
  4: [
    { mode: '2d', set: 'B' },
    { mode: '3d', set: 'A' },
  ],
}

/** Nhóm của P01, P02... đã bốc thăm sẵn, giống khao-sat/phieu-do-thoi-gian.csv. */
export const ASSIGNED_GROUPS: readonly Group[] = [
  2, 1, 3, 4, 4, 2, 1, 3, 4, 1, 3, 2, 1, 2, 4, 3, 4, 3, 2, 1, 2, 3, 1, 4,
]

type PriceRule = { section: string; rows?: string; price: number }

type Room = { venue: string; title: string; prices: readonly PriceRule[] }

/**
 * Giá ghi thẳng ở đây, bằng giá suất tối của hai sự kiện mẫu. Lấy giá từ suất thật thì ban tổ chức đổi
 * giá giữa chừng là người trước và người sau làm hai đề khác nhau. Luật đứng sau đè luật đứng trước.
 */
export const ROOMS: Record<TaskNumber, Room> = {
  1: {
    venue: 'cinema-01',
    title: 'Trạm Cuối Trên Mây',
    prices: [
      { section: 'MAIN', price: 90_000 },
      { section: 'MAIN', rows: 'EFGH', price: 115_000 },
    ],
  },
  2: {
    venue: 'concert-01',
    title: 'Đêm Nhạc Sóng Ngầm',
    prices: [
      { section: 'Sàn', price: 1_200_000 },
      { section: 'Sàn', rows: 'ABCDE', price: 1_800_000 },
      { section: 'Tầng 1', price: 850_000 },
      { section: 'Tầng 2', price: 450_000 },
    ],
  },
}

export type Step =
  | { kind: 'practice'; turn: 0 | 1 }
  | { kind: 'task'; turn: 0 | 1; task: TaskNumber }
  | { kind: 'rating'; turn: 0 | 1; task: TaskNumber }
  | { kind: 'preference' }
  | { kind: 'thanks' }

/** Bài làm của một người, từ đầu tới cuối. */
export const STEPS: readonly Step[] = [
  ...([0, 1] as const).flatMap((turn): Step[] => [
    { kind: 'practice', turn },
    ...([1, 2] as const).flatMap((task): Step[] => [
      { kind: 'task', turn, task },
      { kind: 'rating', turn, task },
    ]),
  ]),
  { kind: 'preference' },
  { kind: 'thanks' },
]

const TARGET_ROW = { A: 'F', B: 'C' }
const HIGHEST_PRICE = { A: 850_000, B: 1_200_000 }

export function promptOf(task: TaskNumber, set: Turn['set']): string {
  if (task === 1) {
    return `Chọn hai ghế liền nhau ở hàng ${TARGET_ROW[set]}, trong khu giữa hai lối đi.`
  }
  const price = { A: '850 nghìn', B: '1 triệu 200 nghìn' }[set]
  return `Chọn hai ghế liền nhau mà bạn thích nhất, mỗi vé không quá ${price}.`
}

export function pricesOf(task: TaskNumber, seats: readonly Seat[]): ReadonlyMap<number, number> {
  const rules = ROOMS[task].prices
  return new Map(
    seats.map(({ id, section, row }) => [
      id,
      rules.findLast((rule) => rule.section === section && (rule.rows?.includes(row) ?? true))!
        .price,
    ]),
  )
}

/** Hai ghế có đúng yêu cầu của đề không. */
export function meetsPrompt(
  task: TaskNumber,
  set: Turn['set'],
  chosen: readonly Seat[],
  allSeats: readonly Seat[],
): boolean {
  const [first, second] = chosen
  if (chosen.length !== 2 || !first || !second) return false
  // Hai ghế khác `segment` là có lối đi cắt ngang, dù số ghế liền nhau.
  const areNeighbors =
    first.section === second.section &&
    first.row === second.row &&
    first.segment === second.segment &&
    Math.abs(first.number - second.number) === 1
  if (!areNeighbors) return false
  if (task === 2) {
    const prices = pricesOf(task, chosen)
    return chosen.every(({ id }) => prices.get(id)! <= HIGHEST_PRICE[set])
  }
  const segments = allSeats.filter(({ row }) => row === first.row).map(({ segment }) => segment)
  const isBetweenAisles =
    first.segment > Math.min(...segments) && first.segment < Math.max(...segments)
  return first.row === TARGET_ROW[set] && isBetweenAisles
}
