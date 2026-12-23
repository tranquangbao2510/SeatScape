import { expect, test } from 'vitest'
import { cinemaLayout } from '../testLayout'
import type { Seat } from '../venueLayout'
import { markerGroups } from './markerGroups'

const base = cinemaLayout(1).seats[0]!
const seat = (row: string, number: number, segment = 1): Seat => ({
  ...base,
  id: row.charCodeAt(0) * 100 + number,
  row,
  number,
  segment,
  x: number,
})

test('ghế liền nhau chung một nhãn ở giữa nhóm, dù chọn theo thứ tự nào', () => {
  const groups = markerGroups([seat('F', 9), seat('F', 7), seat('F', 8), seat('C', 2)])
  expect(groups.map(({ text, x }) => [text, x])).toEqual([
    ['F7 đến 9', 8],
    ['C2', 2],
  ])
  expect(markerGroups([seat('F', 7), seat('F', 8)])[0]).toMatchObject({ text: 'F7, 8', x: 7.5 })
})

test('cách nhau một ghế hay một lối đi thì hai nhãn', () => {
  expect(markerGroups([seat('F', 1), seat('F', 3)])).toHaveLength(2)
  expect(markerGroups([seat('F', 1, 1), seat('F', 2, 2)])).toHaveLength(2)
})
