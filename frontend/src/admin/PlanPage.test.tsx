import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { openPage } from '../openPage'
import { concertLayout } from '../venue/testLayout'
import type { CurrentPlan, PlanPreview, SeatingPlan } from './plan'

vi.mock('../venue/hasWebGL', () => ({ hasWebGL: () => false }))

const section = (code: string, firstRowZ: number) => ({
  code,
  shape: 'STRAIGHT' as const,
  seatType: 'FOLDING' as const,
  rows: 2,
  seatsPerRow: 4,
  firstRowY: 0,
  firstRowZ,
  centerX: 0,
  rowDepth: 1,
  riserHeight: 0,
  seatSpacing: 0.6,
  aislesAfterSeat: [],
  aisleWidth: 1.2,
  rowEnds: 'OPEN' as const,
})
const CURRENT: CurrentPlan = {
  code: 'san',
  name: 'Sân thử',
  revision: 3,
  plan: {
    sections: [section('Trước', 6), section('Sau', 12)],
    prices: { Trước: 300_000, Sau: 200_000 },
  },
}
const PREVIEW: PlanPreview = {
  layout: { ...concertLayout(), outdoor: true },
  held: [],
  sold: [],
  impact: { lost: [], moved: [] },
}

let previewAnswer: () => Response
let saveAnswer: () => Response | Promise<Response>
let saved: { revision: number; plan: SeatingPlan; allowsMoving: boolean }[]

beforeEach(() => {
  previewAnswer = () => Response.json(PREVIEW)
  saveAnswer = () => Response.json({ ...CURRENT, revision: 4, plan: saved.at(-1)!.plan })
  saved = []
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    switch (path) {
      case '/api/auth/me':
        return Response.json({ user: { email: 'a@example.com', role: 'ADMIN' } })
      case '/api/admin/venues/san/plan':
        if (init?.method !== 'PUT') return Response.json(CURRENT)
        saved.push(JSON.parse(init.body as string))
        return saveAnswer()
      case '/api/admin/venues/san/plan/preview':
        return previewAnswer()
      default:
        return new Response(null, { status: 404 })
    }
  })
})

const saveButton = () => screen.getByRole('button', { name: 'Lưu sơ đồ' })
const canSave = () => waitFor(() => expect(saveButton()).toBeEnabled(), { timeout: 2000 })

async function openPlan() {
  const router = openPage('/admin/venues/san')
  await screen.findByText(/Tổng cộng 4 ghế, 2 khu/, undefined, { timeout: 2000 })
  return router
}

const zone = (name: string) =>
  screen.getByText(name, { selector: '.zone > summary' }).parentElement!

function type(zoneName: string, label: string, value: string) {
  fireEvent.change(within(zone(zoneName)).getByLabelText(label), { target: { value } })
}

test('sửa số hàng và giá rồi lưu', async () => {
  await openPlan()
  expect(saveButton()).toBeDisabled()

  type('Sau', 'Số hàng', '5')
  type('Sau', 'Giá vé (đồng)', '250000')
  await canSave()
  await act(async () => fireEvent.click(saveButton()))

  expect(await screen.findByText(/Đã lưu/)).toBeInTheDocument()
  expect(saved).toHaveLength(1)
  expect(saved[0]).toMatchObject({ revision: 3, allowsMoving: false })
  expect(saved[0]!.plan.sections[1]).toMatchObject({ code: 'Sau', rows: 5 })
  expect(saved[0]!.plan.prices).toEqual({ Trước: 300_000, Sau: 250_000 })
  expect(saveButton()).toBeDisabled()
})

test('đang lưu thì khoá các ô, lưu xong mở lại', async () => {
  let answer!: (response: Response) => void
  saveAnswer = () => new Promise((resolve) => (answer = resolve))
  await openPlan()
  type('Sau', 'Số hàng', '5')
  await canSave()
  await act(async () => fireEvent.click(saveButton()))

  const rows = within(zone('Sau')).getByLabelText('Số hàng')
  expect(rows).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Thêm khu' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Bỏ các thay đổi' })).toBeDisabled()

  await act(async () => answer(Response.json({ ...CURRENT, revision: 4, plan: saved[0]!.plan })))
  expect(await screen.findByText(/Đã lưu/)).toBeInTheDocument()
  expect(rows).toBeEnabled()
})

test('đầu hàng bị chặn thì nhắc ở mức thấp hơn, và lưu kèm', async () => {
  await openPlan()
  const seat = PREVIEW.layout.seats[0]!
  const seats = Array.from({ length: 15 }, (_, i) => ({
    ...seat,
    id: i + 1,
    section: 'Sau',
    row: 'A',
    number: i + 1,
    segment: 1,
  }))
  previewAnswer = () => Response.json({ ...PREVIEW, layout: { ...PREVIEW.layout, seats } })
  type('Sau', 'Ghế mỗi hàng', '15')
  await canSave()
  expect(screen.queryByText(/Sau có dãy/)).not.toBeInTheDocument()

  type('Sau', 'Hai đầu hàng', 'RIGHT_BLOCKED')
  expect(
    await screen.findByText(
      /Sau có dãy 15 ghế liền nhau, chỉ ra được một đầu.*không quá 14/,
      undefined,
      {
        timeout: 2000,
      },
    ),
  ).toBeInTheDocument()
  await canSave()
  await act(async () => fireEvent.click(saveButton()))
  expect(saved[0]!.plan.sections[1]).toMatchObject({ code: 'Sau', rowEnds: 'RIGHT_BLOCKED' })
})

test('ô sai thì không lưu được và nói sai ở đâu', async () => {
  await openPlan()
  type('Trước', 'Số hàng', '0')
  expect(screen.getByText('Từ 1 đến 100')).toBeInTheDocument()
  expect(saveButton()).toBeDisabled()
})

test('không kê được thì hiện lý do của backend', async () => {
  await openPlan()
  previewAnswer = () => Response.json({ detail: 'Hai khu chồng lên nhau' }, { status: 400 })
  type('Sau', 'Cách sân khấu (m)', '6')
  expect(
    await screen.findByText('Hai khu chồng lên nhau', undefined, { timeout: 2000 }),
  ).toBeInTheDocument()
  expect(saveButton()).toBeDisabled()
})

test('mất ghế đã bán thì không cho lưu', async () => {
  await openPlan()
  const seat = { section: 'Sau', row: 'B', number: 4, isSold: true }
  previewAnswer = () => Response.json({ ...PREVIEW, impact: { lost: [seat], moved: [] } })
  type('Sau', 'Số hàng', '1')
  expect(
    await screen.findByText(/bỏ mất 1 ghế.*Sau: B4/, undefined, { timeout: 2000 }),
  ).toBeInTheDocument()
  expect(saveButton()).toBeDisabled()
})

test('dời ghế đã bán thì phải đồng ý, sửa tiếp thì phải đồng ý lại', async () => {
  await openPlan()
  const seat = { section: 'Sau', row: 'B', number: 4, isSold: true }
  previewAnswer = () => Response.json({ ...PREVIEW, impact: { lost: [], moved: [seat] } })
  type('Sau', 'Cách sân khấu (m)', '13')
  const consent = await screen.findByLabelText('Vẫn dời các ghế này', undefined, { timeout: 2000 })
  expect(saveButton()).toBeDisabled()
  fireEvent.click(consent)
  await canSave()

  type('Sau', 'Cách sân khấu (m)', '14')
  expect(
    await screen.findByLabelText('Vẫn dời các ghế này', undefined, { timeout: 2000 }),
  ).not.toBeChecked()
  fireEvent.click(screen.getByLabelText('Vẫn dời các ghế này'))
  await act(async () => fireEvent.click(saveButton()))
  expect(saved[0]).toMatchObject({ allowsMoving: true })
})

test('có người lưu bản khác trước thì mời tải lại', async () => {
  await openPlan()
  saveAnswer = () =>
    Response.json({ reason: 'STALE', detail: 'Đã sửa ở nơi khác' }, { status: 409 })
  type('Sau', 'Số hàng', '5')
  await canSave()
  await act(async () => fireEvent.click(saveButton()))

  expect(await screen.findByText('Đã sửa ở nơi khác')).toBeInTheDocument()
  await act(async () => fireEvent.click(screen.getByRole('button', { name: /Tải bản mới/ })))
  await screen.findByText(/Tổng cộng 4 ghế, 2 khu/, undefined, { timeout: 2000 })
  expect(within(zone('Sau')).getByLabelText('Số hàng')).toHaveValue(2)
})

test('chưa lưu mà rời trang thì hỏi lại', async () => {
  const router = await openPlan()
  fireEvent.click(screen.getByRole('button', { name: 'Thêm khu' }))
  await act(async () => fireEvent.click(screen.getByRole('link', { name: 'Quản trị' })))
  expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/admin/venues/san')

  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Ở lại' })))
  expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/admin/venues/san')
  expect(screen.getByText('Khu 3', { selector: '.zone > summary' })).toBeInTheDocument()

  await act(async () => fireEvent.click(screen.getByRole('link', { name: 'Quản trị' })))
  await act(async () => fireEvent.click(screen.getByRole('button', { name: /rời đi/ })))
  expect(router.state.location.pathname).toBe('/admin')
})
