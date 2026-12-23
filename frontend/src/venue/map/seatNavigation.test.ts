import { expect, test } from 'vitest'
import { seatCode } from '../seatSelection'
import { cinemaLayout, concertLayout } from '../testLayout'
import type { VenueLayout } from '../venueLayout'
import { mapRows } from './mapGeometry'
import { seatAfterKey } from './seatNavigation'

function press(layout: VenueLayout, from: string, key: string, ctrlKey = false) {
  const seat = layout.seats.find((s) => seatCode(s) === from)!
  const next = seatAfterKey(mapRows(layout), seat, { key, ctrlKey })
  return next && seatCode(next)
}

test('mũi tên đi theo đúng hướng trên hình, hết đường thì đứng yên', () => {
  const layout = cinemaLayout(8)
  expect(press(layout, 'B1', 'ArrowRight')).toBe('B2')
  expect(press(layout, 'B2', 'ArrowRight')).toBe('B2')
  expect(press(layout, 'B2', 'ArrowLeft')).toBe('B1')
  expect(press(layout, 'B2', 'ArrowUp')).toBe('A2')
  expect(press(layout, 'A2', 'ArrowUp')).toBe('A2')
  expect(press(layout, 'B2', 'ArrowDown')).toBe('C2')
  expect(press(layout, 'H1', 'ArrowDown')).toBe('H1')
})

test('Home, End và Page Up, Page Down', () => {
  const layout = cinemaLayout(8)
  expect(press(layout, 'C2', 'Home')).toBe('C1')
  expect(press(layout, 'C1', 'End')).toBe('C2')
  expect(press(layout, 'C2', 'Home', true)).toBe('A1')
  expect(press(layout, 'C1', 'End', true)).toBe('H2')
  expect(press(layout, 'B2', 'PageDown')).toBe('G2')
  expect(press(layout, 'G2', 'PageDown')).toBe('H2')
  expect(press(layout, 'C2', 'PageUp')).toBe('A2')
})

test('đi lên, xuống thì qua được khu khác, tới ghế gần nhất', () => {
  const layout = concertLayout()
  expect(press(layout, 'Tầng 1 A2', 'ArrowDown')).toBe('Tầng 2 A2')
  expect(press(layout, 'Tầng 2 A1', 'ArrowUp')).toBe('Tầng 1 A1')
})

test('phím khác thì bỏ qua', () => {
  expect(press(cinemaLayout(2), 'A1', 'Tab')).toBeNull()
  expect(press(cinemaLayout(2), 'A1', 'x')).toBeNull()
})
