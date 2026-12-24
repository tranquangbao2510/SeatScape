import { act, fireEvent, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import assignment from '../../../khao-sat/phieu-do-thoi-gian.csv?raw'
import { openPage } from '../openPage'
import { hasWebGL } from '../venue/hasWebGL'
import type VenueScene from '../venue/scene/VenueScene'
import { cinemaLayout, concertLayout } from '../venue/testLayout'
import type { Seat } from '../venue/venueLayout'
import { ASSIGNED_GROUPS, GROUPS, LIMIT, meetsPrompt, pricesOf, STEPS } from './plan'
import { loadRuns, nextPerson, saveRun, toCsv, type Run } from './runs'

vi.mock('../venue/hasWebGL')
vi.mock('../venue/scene/VenueScene', () => ({
  default: ({ onDrawn }: ComponentProps<typeof VenueScene>) => (
    <button onClick={onDrawn}>vẽ xong</button>
  ),
}))

const run = (code: string, changes: Partial<Run> = {}): Run => ({
  id: code,
  code,
  group: 1,
  isTrial: false,
  screen: '1536x864',
  layouts: 'x',
  results: [],
  preference: null,
  status: 'done',
  note: '',
  ...changes,
})

beforeEach(() => {
  vi.mocked(hasWebGL).mockReturnValue(true)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      if (path.includes('cinema')) return Response.json(cinemaLayout(6))
      if (path.includes('concert')) return Response.json(concertLayout())
      return new Response(null, { status: 401 })
    }),
  )
})

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

test('cách chia nhóm và thứ tự giống hệt phiếu đã bốc thăm', () => {
  const [, ...lines] = assignment.trim().split(/\r?\n/)
  const sheet = lines.map((line) => line.split(',').slice(0, 6).join())
  const tasks = STEPS.filter((step) => step.kind === 'task')
  const mine = ASSIGNED_GROUPS.flatMap((group, i) =>
    tasks.map(({ turn, task }) => {
      const { mode, set } = GROUPS[group][turn]
      const code = `P${String(i + 1).padStart(2, '0')}`
      return [code, group, turn + 1, mode.toUpperCase(), set, task].join()
    }),
  )
  expect(mine).toEqual(sheet)
})

test('chấm đúng yêu cầu của đề', () => {
  const [base] = cinemaLayout(1).seats
  const seat = (section: string, row: string, number: number, segment: number): Seat => ({
    ...base!,
    id: number,
    section,
    row,
    number,
    segment,
  })
  const row = (name: string) =>
    Array.from({ length: 15 }, (_, i) => seat('MAIN', name, i + 1, i < 4 ? 1 : i < 11 ? 2 : 3))
  const pick = (name: string, ...numbers: number[]) =>
    row(name).filter(({ number }) => numbers.includes(number))
  const check = (set: 'A' | 'B', chosen: Seat[]) => meetsPrompt(1, set, chosen, row('F'))
  expect(check('A', pick('F', 5, 6))).toBe(true)
  expect(check('A', pick('F', 10, 11).reverse())).toBe(true)
  expect(check('A', pick('F', 5, 7))).toBe(false)
  expect(check('A', pick('F', 4, 5))).toBe(false)
  expect(check('A', pick('F', 1, 2))).toBe(false)
  expect(check('A', pick('F', 5))).toBe(false)
  expect(meetsPrompt(1, 'B', pick('F', 5, 6), row('F'))).toBe(false)
  expect(meetsPrompt(1, 'B', pick('C', 5, 6), row('C'))).toBe(true)

  const pair = (section: string, name: string) => [
    seat(section, name, 9, 2),
    seat(section, name, 10, 2),
  ]
  const isGood = (set: 'A' | 'B', chosen: Seat[]) => meetsPrompt(2, set, chosen, chosen)
  expect(isGood('A', pair('Tầng 1', 'A'))).toBe(true)
  expect(isGood('A', pair('Sàn', 'F'))).toBe(false)
  expect(isGood('B', pair('Sàn', 'F'))).toBe(true)
  expect(isGood('B', pair('Sàn', 'E'))).toBe(false)
  expect([...pricesOf(2, pair('Tầng 2', 'A')).values()]).toEqual([450_000, 450_000])
})

test('bỏ dở thì người sau làm lại đúng mã đó, đủ 24 người thì dừng', () => {
  expect(nextPerson([], false)).toEqual({ code: 'P01', group: 2 })
  const some = [run('P01'), run('P02', { status: 'stopped' })]
  expect(nextPerson(some, false)?.code).toBe('P02')
  expect(toCsv(some, false)).toContain('P02-bo-do-1,1,')
  expect(toCsv(some, false)).not.toContain('CHAY_THU')
  const all = ASSIGNED_GROUPS.map((_, i) => run(`P${String(i + 1).padStart(2, '0')}`))
  expect(nextPerson(all, false)).toBeNull()
})

test('chạy thử và đo thật cất riêng nhau', () => {
  saveRun(run('P01'))
  saveRun(run('THU1', { isTrial: true }))
  saveRun(run('P01', { note: 'sửa' }))
  expect(loadRuns(false).map(({ code, note }) => [code, note])).toEqual([['P01', 'sửa']])
  expect(loadRuns(true).map(({ code }) => code)).toEqual(['THU1'])
})

test('đo thật: phải bấm thử đủ một phút, hết 180 giây thì tự dừng, dừng giữa chừng thì không giữ gì', async () => {
  openPage('/study')
  await screen.findByRole('button', { name: 'Bắt đầu P01' })
  vi.useFakeTimers()
  try {
    click('Bắt đầu P01')
    click('Có, tôi đồng ý')
    expect(loadRuns(false)).toMatchObject([{ code: 'P01', status: 'started' }])
    // P01 thuộc nhóm 2, làm 2D trước.
    click('Bấm thử')
    act(() => vi.advanceTimersByTime(20_000))
    click('Tôi quen rồi')
    expect(screen.getByRole('status')).toHaveTextContent('Bấm thử thêm 40 giây nữa nhé.')
    act(() => vi.advanceTimersByTime(40_000))
    click('Tôi quen rồi')

    click('Bắt đầu')
    act(() => vi.advanceTimersByTime(LIMIT * 1000 - 1))
    expect(screen.queryByText(/Hết giờ/)).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(1))
    expect(screen.getByRole('heading', { name: 'Hết giờ rồi, không sao cả' })).toBeInTheDocument()

    click('Dừng thử')
    click('Dừng hẳn')
    expect(loadRuns(false)).toMatchObject([{ status: 'stopped', results: [] }])
    expect(screen.getByText(/1 lần bỏ dở. Tiếp theo là P01/)).toBeInTheDocument()
  } finally {
    vi.useRealTimers()
  }
})

test('phòng 3D chưa vẽ xong thì chưa bắt đầu được', async () => {
  openPage('/study')
  fireEvent.click(await screen.findByRole('button', { name: 'Chạy thử' }))
  click('Có, tôi đồng ý')
  const start = screen.getByRole('button', { name: 'Đang dựng phòng…' })
  fireEvent.click(start)
  expect(screen.getByRole('heading', { name: 'Làm quen với phòng 3D' })).toBeInTheDocument()

  fireEvent.click(await screen.findByText('vẽ xong'))
  click('Bấm thử')
  expect(screen.queryByRole('heading', { name: 'Làm quen với phòng 3D' })).not.toBeInTheDocument()
})

test('số liệu đã lưu bị hỏng thì báo, không ghi đè', async () => {
  localStorage.setItem('seatscape.study', '{hỏng')
  openPage('/study')
  expect(
    await screen.findByRole('heading', { name: 'Không đọc được số liệu đã lưu' }),
  ).toBeInTheDocument()
  expect(localStorage.getItem('seatscape.study')).toBe('{hỏng')
})
