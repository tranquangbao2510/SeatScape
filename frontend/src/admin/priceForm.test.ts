import { expect, test } from 'vitest'
import { checkPrices, fromForm, toForm } from './priceForm'
import type { Price } from './programme'

const SECTIONS = [
  { code: 'Sàn', rows: ['A', 'B', 'C', 'D', 'E'] },
  { code: 'Tầng 1', rows: ['A'] },
]
const PRICES: Price[] = [
  { section: 'Sàn', rows: [], price: 50_000 },
  { section: 'Sàn', rows: ['A', 'B', 'E'], price: 90_000 },
  { section: 'Tầng 1', rows: [], price: 40_000 },
]

test('các hàng liền nhau cùng giá gộp thành một dòng', () => {
  const [floor, balcony] = toForm(SECTIONS, PRICES)
  expect(floor!.price).toBe('50000')
  expect(floor!.special.map(({ from, to, price }) => [from, to, price])).toEqual([
    ['A', 'B', '90000'],
    ['E', 'E', '90000'],
  ])
  expect(balcony).toMatchObject({ price: '40000', special: [] })
})

test('không sửa gì thì gửi lên đúng giá cũ của từng hàng', () => {
  const form = toForm(SECTIONS, PRICES)
  expect(checkPrices(form).size).toBe(0)
  expect(fromForm(form)).toEqual([
    { section: 'Sàn', rows: [], price: 50_000 },
    { section: 'Sàn', rows: ['A', 'B'], price: 90_000 },
    { section: 'Sàn', rows: ['E'], price: 90_000 },
    { section: 'Tầng 1', rows: [], price: 40_000 },
  ])
})

test('chọn hàng ngược thứ tự vẫn hiểu', () => {
  const form = toForm(SECTIONS, PRICES)
  form[0]!.special = [{ key: 1, from: 'D', to: 'B', price: '1000' }]
  expect(fromForm(form)[1]!.rows).toEqual(['B', 'C', 'D'])
})

test('nhắc khi thiếu giá, giá sai, hoặc một hàng có hai giá riêng', () => {
  const form = toForm(SECTIONS, [])
  form[0]!.price = '-5'
  form[0]!.special = [
    { key: 1, from: 'A', to: 'C', price: '1000' },
    { key: 2, from: 'C', to: 'D', price: '2000' },
    { key: 3, from: 'E', to: 'E', price: '100000001' },
  ]
  const problems = checkPrices(form)
  expect(problems.get('Sàn')).toMatch(/từ 0 đồng/)
  expect(problems.get('Tầng 1')).toBe('Nhập giá vé.')
  expect(problems.has(1)).toBe(false)
  expect(problems.get(2)).toBe('Hàng C có hai giá riêng.')
  expect(problems.get(3)).toMatch(/100 triệu/)
})
