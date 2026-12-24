import { expect, test } from 'vitest'
import type { SeatingPlan } from './plan'
import { evenAisles, newZone, problemsOf, toForms, toPlan, type ZoneForm } from './zoneForm'

const PLAN: SeatingPlan = {
  sections: [
    {
      code: 'Khu A',
      shape: 'STRAIGHT',
      seatType: 'FOLDING',
      rows: 10,
      seatsPerRow: 14,
      firstRowY: 0,
      firstRowZ: 12,
      centerX: -5,
      rowDepth: 0.95,
      riserHeight: 0,
      seatSpacing: 0.55,
      aislesAfterSeat: [7],
      aisleWidth: 1.5,
      rowEnds: 'OPEN',
    },
    {
      code: 'Khán đài',
      shape: 'ARC',
      seatType: 'FOLDING',
      rows: 6,
      firstRowY: 0.6,
      firstRowRadius: 32,
      rowDepth: 1,
      riserHeight: 0.4,
      sweepDegrees: 70,
      blocks: 5,
      seatSpacing: 0.55,
      aisleWidth: 1.5,
      rowEnds: 'LEFT_BLOCKED',
    },
  ],
  prices: { 'Khu A': 900_000, 'Khán đài': 650_000 },
}

const zone = (change: Partial<ZoneForm>): ZoneForm => ({ ...toForms(PLAN)[0]!, ...change })

test('mở ra rồi lưu lại mà không sửa gì thì sơ đồ y nguyên', () => {
  const forms = toForms(PLAN)
  expect(problemsOf(forms)).toEqual([{}, {}])
  expect(toPlan(forms)).toEqual(PLAN)
})

test('lối đi chia hàng ghế thành các dãy cân hai bên', () => {
  expect(evenAisles(24, 0)).toEqual([])
  expect(evenAisles(24, 1)).toEqual([12])
  expect(evenAisles(20, 2)).toEqual([7, 13])
  // Dãy 3, 2, 2, 3.
  expect(evenAisles(10, 3)).toEqual([3, 5, 7])
  for (let seats = 1; seats <= 60; seats++) {
    for (let aisles = 0; aisles < seats && aisles <= 12; aisles++) {
      const after = evenAisles(seats, aisles)
      // Backend đòi số tăng dần và luôn có ghế ở hai bên lối đi.
      const edges = [0, ...after, seats]
      expect(edges.every((edge, i) => i === 0 || edge > edges[i - 1]!)).toBe(true)
    }
  }
})

test('nói rõ ô nào sai', () => {
  const [problems] = problemsOf([zone({ name: ' ', rows: '', seatsPerRow: '2.5', distance: '1' })])
  expect(problems).toEqual({
    name: 'Chưa có tên',
    rows: 'Phải là một số',
    seatsPerRow: 'Phải là số nguyên',
    distance: 'Từ 2 đến 100',
  })
  // Sát hơn 0,95 m thì khe giữa hai hàng quá hẹp để bước vào.
  expect(problemsOf([zone({ rowDepth: '0.9' })])[0]).toEqual({ rowDepth: 'Từ 0,95 đến 3' })
  expect(problemsOf([zone({ rowDepth: '0.95' })])[0]).toEqual({})
  expect(problemsOf([zone({ aisleWidth: '1' })])[0]).toEqual({ aisleWidth: 'Từ 1,1 đến 5' })
  expect(problemsOf([zone({ aisleWidth: '1.1' })])[0]).toEqual({})
  expect(problemsOf([zone({ seatsPerRow: '3', aisles: '3' })])[0]).toHaveProperty('aisles')
  expect(problemsOf([zone({}), zone({ name: 'Khu A ' })])).toEqual([
    { name: 'Trùng tên với khu khác' },
    { name: 'Trùng tên với khu khác' },
  ])
  // Ô không dùng tới của kiểu hàng kia thì không xét.
  expect(problemsOf([zone({ shape: 'ARC', seatsPerRow: '' })])).toEqual([{}])
})

test('khu mới có tên và khoá riêng', () => {
  const forms = [...toForms(PLAN), zone({ key: 9, name: 'Khu 4' })]
  const added = newZone(forms, 45)
  expect(added.name).toBe('Khu 5')
  expect(added.key).toBe(10)
  expect(problemsOf([...forms, added])).toEqual([{}, {}, {}, {}])
})
