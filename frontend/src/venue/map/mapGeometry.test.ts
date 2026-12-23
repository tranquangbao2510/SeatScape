import { expect, test } from 'vitest'
import { cinemaLayout, concertLayout } from '../testLayout'
import { frontArea, mapBounds, mapRows, rowLabels, sectionLabels } from './mapGeometry'

test('gom ghế thành từng hàng, hàng A của hai khu là hai hàng khác nhau', () => {
  expect(mapRows(cinemaLayout(3)).map(({ key, seats }) => [key, seats.length])).toEqual([
    ['MAIN/A', 2],
    ['MAIN/B', 2],
    ['MAIN/C', 2],
  ])
  expect(mapRows(concertLayout()).map(({ key }) => key)).toEqual(['Tầng 1/A', 'Tầng 2/A'])
})

test('tên hàng nằm ngoài hai đầu hàng, hàng cong thì theo chiều cong', () => {
  const [left, right] = rowLabels(mapRows(cinemaLayout(1)))
  expect(left).toMatchObject({ text: 'A', x: -1.75, z: 5.6 })
  expect(right).toMatchObject({ text: 'A', x: 1.75, z: 5.6 })

  // Hàng cong bán kính 20,5 m: nhãn vẫn cách sân khấu gần bằng ghế, và lui về phía sân khấu.
  const [arcLeft] = rowLabels(mapRows(concertLayout()))
  expect(Math.hypot(arcLeft!.x, arcLeft!.z)).toBeCloseTo(20.5, 1)
  expect(arcLeft!.x).toBeLessThan(-10.25)
  expect(arcLeft!.z).toBeLessThan(20.5 * Math.cos(Math.PI / 6))
})

test('chỉ ghi tên khu khi phòng có nhiều khu', () => {
  expect(sectionLabels(mapRows(cinemaLayout(3)))).toEqual([])
  expect(sectionLabels(mapRows(concertLayout())).map(({ text }) => text)).toEqual([
    'Tầng 1',
    'Tầng 1',
    'Tầng 2',
    'Tầng 2',
  ])
})

test('hai khu đứng cạnh nhau thì chỉ ghi tên ở phía còn trống', () => {
  const cinema = cinemaLayout(2)
  // Dời hàng B sang bên phải hàng A, thành khu riêng.
  const seats = cinema.seats.map((seat) =>
    seat.row === 'A'
      ? { ...seat, section: 'Trái' }
      : { ...seat, section: 'Phải', x: seat.x + 5, z: 5.6 },
  )
  const tiers = cinema.tiers.map((tier) => ({
    ...tier,
    section: tier.row === 'A' ? 'Trái' : 'Phải',
  }))
  expect(sectionLabels(mapRows({ ...cinema, seats, tiers })).map(({ key }) => key)).toEqual([
    'Trái/1',
    'Phải/2',
  ])
})

test('thứ tự khu theo bậc từ trước ra sau, không theo bảng chữ cái của danh sách ghế', () => {
  const layout = concertLayout()
  const rows = mapRows({ ...layout, seats: layout.seats.toReversed() })
  expect(rows.map(({ key }) => key)).toEqual(['Tầng 1/A', 'Tầng 2/A'])
})

test('tên khu dài không đè lên tên hàng và không bị cắt ở mép', () => {
  const cinema = cinemaLayout(2)
  // Hàng A thuộc khu này, hàng B thuộc khu kia, đều là hàng thẳng.
  const rename = <T extends { row: string }>(item: T) => ({
    ...item,
    section: item.row === 'A' ? 'Sàn' : 'Khán đài A',
  })
  const layout = {
    ...cinema,
    seats: cinema.seats.map(rename),
    tiers: cinema.tiers.map(rename),
  }
  const rows = mapRows(layout)
  const label = sectionLabels(rows).find(({ key }) => key === 'Khán đài A/1')!
  const rowLabel = rowLabels(rows)[0]!
  expect(label.x + label.halfWidth).toBeLessThan(rowLabel.x - 0.2)
  expect(mapBounds(layout, [label]).left).toBeLessThan(label.x - label.halfWidth)
})

test('màn hình lùi vào trong thì sơ đồ cũng vẽ lùi', () => {
  const layout = cinemaLayout(1)
  const { top, height } = frontArea({ ...layout, focus: { ...layout.focus, z: -3 } })
  expect(top + height).toBeCloseTo(-3)
})

test('khung chứa đủ sân khấu, ghế và nhãn', () => {
  for (const layout of [cinemaLayout(3), concertLayout()]) {
    const rows = mapRows(layout)
    const labels = [...rowLabels(rows), ...sectionLabels(rows)]
    const { left, top, width, height } = mapBounds(layout, labels)
    for (const { x, z } of [...layout.seats, ...labels]) {
      expect(x).toBeGreaterThan(left)
      expect(x).toBeLessThan(left + width)
      expect(z).toBeGreaterThan(top)
      expect(z).toBeLessThan(top + height)
    }
    expect(top).toBeLessThan(layout.stage ? -layout.stage.depth : 0)
  }
})
