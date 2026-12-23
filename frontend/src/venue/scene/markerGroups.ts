import { seatCode } from '../seatSelection'
import type { Seat } from '../venueLayout'

export type MarkerGroup = { key: string; text: string; x: number; y: number; z: number }

/**
 * Ghế ngồi liền nhau thì chung một nhãn, đặt ở giữa nhóm. Mỗi ghế một nhãn thì các nhãn đè lên nhau,
 * chỉ đọc được cái cuối.
 */
export function markerGroups(seats: readonly Seat[]): MarkerGroup[] {
  const rows = new Map<string, Seat[]>()
  for (const seat of seats) {
    const row = `${seat.section}/${seat.row}`
    rows.set(row, [...(rows.get(row) ?? []), seat])
  }
  const runs = [...rows.values()].flatMap((row) => {
    const found: Seat[][] = []
    for (const seat of row.sort((a, b) => a.number - b.number)) {
      const last = found.at(-1)?.at(-1)
      const isNext = last?.segment === seat.segment && last.number + 1 === seat.number
      if (isNext) found.at(-1)!.push(seat)
      else found.push([seat])
    }
    return found
  })
  return runs.map((run) => {
    const first = run[0]!
    const last = run.at(-1)!
    // Nhóm chẵn thì giữa nhóm nằm giữa hai ghế.
    const [left, right] = [run[Math.floor((run.length - 1) / 2)]!, run[run.length >> 1]!]
    const rest = run.length === 2 ? `, ${last.number}` : ` đến ${last.number}`
    return {
      key: String(first.id),
      text: seatCode(first) + (run.length === 1 ? '' : rest),
      x: (left.x + right.x) / 2,
      y: left.y,
      z: (left.z + right.z) / 2,
    }
  })
}
