import { fireEvent, render, screen, within } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { SelectedSeats } from './SelectedSeats'
import { cinemaLayout } from './testLayout'

const { seats } = cinemaLayout(3)
const seatA1 = seats[0]!
const seatC2 = seats[5]!

test('không có ghế đang chọn thì không hiển thị gì', () => {
  const { container } = render(
    <SelectedSeats seats={[]} viewedSeatId={null} onView={vi.fn()} onRemove={vi.fn()} />,
  )

  expect(container).toBeEmptyDOMElement()
})

test('hiện ghế theo thứ tự đã chọn, đánh dấu ghế đang xem, bấm nút nào gọi đúng ghế đó', () => {
  const onView = vi.fn()
  const onRemove = vi.fn()
  render(
    <SelectedSeats
      seats={[seatC2, seatA1]}
      viewedSeatId={seatA1.id}
      onView={onView}
      onRemove={onRemove}
    />,
  )

  const [first, second] = within(screen.getByRole('list', { name: 'Ghế đang chọn' }))
    .getAllByRole('listitem')
    .map((item) => within(item))
  const viewC2 = first!.getByRole('button', { name: 'Xem từ: Hàng C, ghế 2' })
  const viewA1 = second!.getByRole('button', { name: 'Xem từ: Hàng A, ghế 1' })
  expect(viewC2).toHaveAttribute('aria-pressed', 'false')
  expect(viewA1).toHaveAttribute('aria-pressed', 'true')

  fireEvent.click(viewC2)
  fireEvent.click(second!.getByRole('button', { name: 'Bỏ chọn: Hàng A, ghế 1' }))
  expect(onView.mock.calls).toEqual([[seatC2]])
  expect(onRemove.mock.calls).toEqual([[seatA1]])
})
