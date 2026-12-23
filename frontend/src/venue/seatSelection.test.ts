import { expect, test } from 'vitest'
import { MAX_SELECTED_SEATS, seatCode, seatName, toggleSeat } from './seatSelection'
import { cinemaLayout } from './testLayout'

test('thêm ghế mới vào cuối mà không sửa mảng đầu vào', () => {
  const selected = Object.freeze([3, 1])

  expect(toggleSeat(selected, 2)).toEqual([3, 1, 2])
  expect(selected).toEqual([3, 1])
})

test('bỏ ghế đã chọn và giữ thứ tự các ghế còn lại', () => {
  expect(toggleSeat([3, 1, 2], 1)).toEqual([3, 2])
})

test('đủ số ghế thì không thêm được nữa nhưng vẫn bỏ bớt được', () => {
  const full = Array.from({ length: MAX_SELECTED_SEATS }, (_, i) => i + 1)

  expect(toggleSeat(full.slice(0, -1), MAX_SELECTED_SEATS)).toEqual(full)
  expect(toggleSeat(full, 99)).toBe(full)
  expect(toggleSeat(full, 1)).toEqual(full.slice(1))
})

test('tạo mã ghế và tên ghế từ hàng và số ghế', () => {
  const seat = { ...cinemaLayout(3).seats[4]!, number: 7 }

  expect(seatCode(seat)).toBe('C7')
  expect(seatName(seat)).toBe('Hàng C, ghế 7')

  // Phòng nhiều khu thì khu nào cũng có ghế C7, phải nói rõ khu.
  const upstairs = { ...seat, section: 'Tầng 1' }
  expect(seatCode(upstairs)).toBe('Tầng 1 C7')
  expect(seatName(upstairs)).toBe('Tầng 1, hàng C, ghế 7')
})
