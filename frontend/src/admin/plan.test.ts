import { expect, test } from 'vitest'
import { concertLayout } from '../venue/testLayout'
import { longRows, type RowEnds, type Section } from './plan'

/** Một khu một hàng, mỗi số trong `blocks` là một dãy ghế giữa hai lối đi. */
function warningsFor(blocks: number[], rowEnds: RowEnds) {
  const layout = concertLayout()
  const seats = blocks.flatMap((length, i) =>
    Array.from({ length }, () => ({
      ...layout.seats[0]!,
      section: 'Khu A',
      row: 'A',
      segment: i + 1,
    })),
  )
  return longRows({ ...layout, seats }, [{ code: 'Khu A', rowEnds } as Section]).map(
    ({ seats, exits, limit }) => ({ seats, exits, limit }),
  )
}

test('ra được hai đầu thì tối đa 28 ghế, một đầu thì 14', () => {
  expect(warningsFor([28], 'OPEN')).toEqual([])
  expect(warningsFor([29], 'OPEN')).toEqual([{ seats: 29, exits: 2, limit: 28 }])
  for (const ends of ['LEFT_BLOCKED', 'RIGHT_BLOCKED'] as const) {
    expect(warningsFor([14], ends)).toEqual([])
    expect(warningsFor([15], ends)).toEqual([{ seats: 15, exits: 1, limit: 14 }])
  }
  expect(warningsFor([1], 'BOTH_BLOCKED')).toEqual([{ seats: 1, exits: 0, limit: 0 }])
})

test('chỉ dãy sát đầu bị chặn mới tính là ra được một đầu', () => {
  expect(warningsFor([14, 28, 28], 'LEFT_BLOCKED')).toEqual([])
  expect(warningsFor([28, 28, 14], 'RIGHT_BLOCKED')).toEqual([])
  expect(warningsFor([14, 28, 14], 'BOTH_BLOCKED')).toEqual([])
  expect(warningsFor([20, 30, 14], 'LEFT_BLOCKED')).toEqual([
    { seats: 20, exits: 1, limit: 14 },
    { seats: 30, exits: 2, limit: 28 },
  ])
})
