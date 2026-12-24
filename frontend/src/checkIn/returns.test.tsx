import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { openPage } from '../openPage'
import { findAdmissions, type Admission, type DoorLog } from './returns'

const admission = (ticketId: number, section = 'MAIN'): Admission => ({
  ticketId,
  seat: { section, row: 'C', number: ticketId },
  usedAt: `2026-12-26T12:00:${String(ticketId).padStart(2, '0')}.123456Z`,
  usedBy: 'binh@example.com',
})

let log: DoorLog
/** Câu trả lời cho lần trả vé tiếp theo. Số là mã lỗi. */
let answer: DoorLog | number
let sent: unknown[]

beforeEach(() => {
  log = { admitted: [admission(12), admission(7)], returned: [] }
  answer = { admitted: [admission(7)], returned: [] }
  sent = []
  document.cookie = 'XSRF-TOKEN=ma-csrf'
  vi.stubGlobal('fetch', async (path: string, init?: RequestInit) => {
    if (path === '/api/auth/me') {
      return Response.json({ user: { email: 'admin@example.com', role: 'ADMIN' } })
    }
    if (path === '/api/sessions/1') {
      const startsAt = '2026-12-26T12:30:00Z'
      return Response.json({ id: 1, title: 'Phim thử', venueName: 'Phòng thử', startsAt })
    }
    if (init?.method !== 'POST') return Response.json(log)
    sent.push(JSON.parse(init.body as string))
    return typeof answer === 'number'
      ? new Response(null, { status: answer })
      : Response.json(answer)
  })
})

async function giveBack(ticketId: number, reason: string) {
  fireEvent.click(await screen.findByRole('button', { name: `Trả vé số ${ticketId}` }))
  fireEvent.change(screen.getByLabelText('Vì sao trả?'), { target: { value: reason } })
  fireEvent.click(screen.getByRole('button', { name: 'Trả về chưa dùng' }))
}

test('phải có lý do mới trả được, trả xong thì vé rời danh sách và vào nhật ký', async () => {
  answer = {
    admitted: [admission(7)],
    returned: [
      {
        admission: admission(12),
        returnedAt: '2026-12-26T12:05:00Z',
        returnedBy: 'admin@example.com',
        reason: 'Nhầm người',
      },
    ],
  }
  openPage('/admin/check-in/1/returns')
  await giveBack(12, '   ')
  expect(sent).toEqual([])

  fireEvent.change(screen.getByLabelText('Vì sao trả?'), { target: { value: ' Nhầm người ' } })
  fireEvent.click(screen.getByRole('button', { name: 'Trả về chưa dùng' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Đã trả vé số 12, ghế C12')
  // Giờ quét phải còn nguyên phần lẻ của giây, không thì backend coi là lần quét khác.
  expect(sent).toEqual([
    { ticketId: 12, usedAt: '2026-12-26T12:00:12.123456Z', reason: 'Nhầm người' },
  ])
  expect(screen.queryByRole('button', { name: 'Trả vé số 12' })).not.toBeInTheDocument()
  const trace = screen.getByText(/^admin@example.com trả lúc 19:05:00/).closest('li')!
  expect(trace).toHaveTextContent('Lý do: Nhầm người')
  expect(within(trace).getByText(/bởi binh@example.com/)).toBeInTheDocument()
})

test('vé vừa đổi trạng thái thì báo, và không coi là đã trả', async () => {
  answer = 409
  openPage('/admin/check-in/1/returns')
  await giveBack(12, 'Nhầm')
  expect(await screen.findByRole('alert')).toHaveTextContent('Hãy bấm Cập nhật')

  log = { admitted: [admission(7)], returned: [] }
  fireEvent.click(screen.getByRole('button', { name: 'Cập nhật' }))
  await screen.findByRole('button', { name: 'Trả vé số 7' })
  expect(screen.queryByRole('button', { name: 'Trả vé số 12' })).not.toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('đông người vào thì chỉ hiện vé mới quét, vé cũ tìm theo số', async () => {
  log.admitted = Array.from({ length: 30 }, (_, i) => admission(30 - i))
  openPage('/admin/check-in/1/returns')
  await screen.findByText(/^Còn 20 vé quét trước đó/)
  expect(screen.queryByRole('button', { name: 'Trả vé số 5' })).not.toBeInTheDocument()

  fireEvent.change(screen.getByLabelText('Số vé hoặc ghế'), { target: { value: '5' } })
  expect(screen.getByRole('button', { name: 'Trả vé số 5' })).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Số vé hoặc ghế'), { target: { value: '99' } })
  expect(screen.getByText('Không có vé đã vào nào như vậy.')).toBeInTheDocument()
})

test('tìm theo số vé phải đúng cả số, theo ghế thì gõ hoa thường hay thiếu dấu cách đều được', () => {
  const admitted = [admission(1), admission(12), admission(31, 'Tầng 1')]
  const idsFor = (typed: string) => findAdmissions(admitted, typed).map((it) => it.ticketId)
  expect(idsFor('')).toEqual([1, 12, 31])
  expect(idsFor('c12')).toEqual([12])
  expect(idsFor('tầng 1C31')).toEqual([31])
})
