import { expect, test } from 'vitest'
import { draftOf, EMPTY_DRAFT, isBlank, readDraft, type WishDraft } from './wishForm'
import type { ParsedWishes } from './advisor'

const read = (change: Partial<WishDraft>) => readDraft({ ...EMPTY_DRAFT, ...change }, 8)

const NOTHING: ParsedWishes = {
  partySize: null,
  budget: null,
  budgetScope: null,
  mustSitTogether: true,
  distancePreference: 'ANY',
  priorities: [],
}

test.each([
  '2000000',
  '2.000.000',
  '2,000,000',
  ' 2 000 000 đ',
  '2.000.000₫',
  '2.000.000 đ ',
  '2.000.000 VND',
  '2000000 đồng',
])('đọc được số tiền "%s"', (budget) => {
  expect(read({ budget, budgetScope: 'TOTAL' }).wishes?.budget).toBe(2_000_000)
})

test.each([
  ['500k', 500_000],
  ['500 K', 500_000],
  ['500 nghìn', 500_000],
  ['1tr', 1_000_000],
  ['2 triệu', 2_000_000],
  ['1,5 triệu', 1_500_000],
  ['1.25tr', 1_250_000],
  ['1tr5', 1_500_000],
])('hiểu số tiền viết tắt "%s"', (budget, amount) => {
  expect(read({ budget, budgetScope: 'TOTAL' }).wishes?.budget).toBe(amount)
})

test.each([
  '1.500k',
  '1tr500',
  'k',
  '1.234 triệu',
  '-5000',
  '500',
  '0',
  'đ',
  '500.00',
  '500,000.00',
  '1.000,000',
])('hỏi lại khi số tiền là "%s"', (budget) => {
  expect(read({ budget, budgetScope: 'TOTAL' }).problems?.budget).toMatch(/^Nhập số tiền/)
})

test('không nhập ngân sách thì không hỏi là cho ai', () => {
  expect(read({ budgetScope: 'PER_TICKET' }).wishes).toMatchObject({
    partySize: 2,
    budget: null,
    budgetScope: null,
  })
})

test('có ngân sách mà chưa rõ cho cả nhóm hay mỗi vé thì hỏi, đi một mình thì khỏi', () => {
  expect(read({ budget: '500000' }).problems).toEqual({
    budgetScope: 'Số tiền này là cho cả nhóm hay cho mỗi vé?',
  })
  expect(read({ budget: '500000', partySize: '1' }).wishes?.budgetScope).toBe('TOTAL')
})

test.each([
  ['', /mấy người/],
  ['0', /từ 1/],
  ['-2', /từ 1/],
  ['2.5', /từ 1/],
  ['hai', /từ 1/],
  ['9', /tối đa 8/],
])('không nhận số người "%s"', (partySize, message) => {
  expect(read({ partySize }).problems?.partySize).toMatch(message)
})

test('câu nói chưa rõ chỗ nào thì để trống chỗ đó, không tự đoán', () => {
  const draft = draftOf({ ...NOTHING, budget: 2_000_000, budgetScope: 'UNKNOWN' })

  expect(draft).toMatchObject({ partySize: '', budget: '2.000.000', budgetScope: null })
  expect(Object.keys(readDraft(draft, 8).problems!)).toEqual(['partySize', 'budgetScope'])
})

test('nhận ra câu không nói gì về chỗ ngồi', () => {
  expect(isBlank(NOTHING)).toBe(true)
  expect(isBlank({ ...NOTHING, distancePreference: 'FAR' })).toBe(false)
  expect(isBlank({ ...NOTHING, mustSitTogether: false })).toBe(false)
})
