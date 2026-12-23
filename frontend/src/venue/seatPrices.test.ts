import { expect, test } from 'vitest'
import { seatPrices } from './seatPrices'
import { cinemaLayout, concertLayout } from './testLayout'

const vnd = (text: string) => text.replace(/\s/g, ' ')

test('mỗi mức giá một màu, đắt trước rẻ sau, và nói rõ là các hàng nào', () => {
  const layout = cinemaLayout(5)
  const prices = new Map(
    layout.seats.map(({ id, row }) => [id, row === 'D' ? 80_000 : 50_000] as const),
  )
  const { tiers, colorOf } = seatPrices(layout, prices)
  expect(tiers.map(({ text, places }) => [vnd(text), places])).toEqual([
    ['80.000 ₫', 'Hàng D'],
    ['50.000 ₫', 'Hàng A đến C, E'],
  ])
  const seatIn = (name: string) => layout.seats.find(({ row }) => row === name)!.id
  expect(colorOf(seatIn('D'))).toBe(tiers[0]!.color)
  expect(colorOf(seatIn('A'))).toBe(tiers[1]!.color)
})

test('cả khu một giá thì chỉ gọi tên khu', () => {
  const layout = concertLayout()
  const prices = new Map(
    layout.seats.map(({ id, section }) => [id, section === 'Tầng 1' ? 9000 : 5000] as const),
  )
  expect(seatPrices(layout, prices).tiers.map(({ places }) => places)).toEqual(['Tầng 1', 'Tầng 2'])
})

test('nhiều giá hơn số màu thì các giá rẻ nhất gộp chung một mức', () => {
  const layout = cinemaLayout(8)
  const rows = [...new Set(layout.seats.map(({ row }) => row))]
  const prices = new Map(
    layout.seats.map(({ id, row }) => [id, (rows.indexOf(row) + 1) * 10_000] as const),
  )
  const { tiers } = seatPrices(layout, prices)
  expect(tiers).toHaveLength(6)
  expect(vnd(tiers.at(-1)!.text)).toBe('10.000 ₫ đến 30.000 ₫')
  expect(tiers.at(-1)!.places).toBe('Hàng A đến C')
})
