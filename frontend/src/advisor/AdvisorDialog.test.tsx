import { act, fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { AdviceResult } from './AdviceResult'
import { AdvisorDialog } from './AdvisorDialog'

const tooMany = () => Response.json({}, { status: 429, headers: { 'Retry-After': '40' } })

let parseAnswer: () => Promise<Response>

beforeEach(() => {
  vi.stubGlobal('fetch', async (path: string) => {
    if (path === '/api/advisor') return Response.json({ understandsText: true })
    if (path === '/api/advisor/parse') return parseAnswer()
    return tooMany()
  })
})

afterEach(() => vi.useRealTimers())

async function open() {
  const ref = createRef<HTMLDialogElement>()
  render(
    <AdvisorDialog
      ref={ref}
      sessionId={1}
      maxSeats={8}
      seatsById={new Map()}
      prices={new Map()}
      taken={new Map()}
      onPick={vi.fn()}
    />,
  )
  act(() => ref.current!.showModal())
  fireEvent.change(await screen.findByLabelText('Bạn muốn ngồi sao?'), {
    target: { value: '2 người' },
  })
}

const read = () => fireEvent.click(screen.getByRole('button', { name: 'Tìm theo câu này' }))

test('gợi ý ghế mà trang chưa biết thì bảo tìm lại, không sập trang', () => {
  render(
    <AdviceResult
      found={{
        wishes: {
          partySize: 2,
          budget: null,
          budgetScope: null,
          mustSitTogether: true,
          distancePreference: 'ANY',
          priorities: [],
        },
        advice: {
          problem: null,
          options: [
            {
              reasons: ['BEST_VIEW'],
              seatIds: [101, 102],
              total: 160_000,
              together: true,
              averageScore: 80,
              lowestScore: 80,
            },
          ],
        },
      }}
      seatsById={new Map()}
      prices={new Map()}
      taken={new Map()}
      onPick={vi.fn()}
      onFix={vi.fn()}
      onSearchAgain={vi.fn()}
    />,
  )
  expect(screen.getByText(/Sơ đồ ghế vừa được đổi/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Tìm lại' })).toBeInTheDocument()
})

test('AI trả lời chậm thì báo, trả lời xong thì thôi báo', async () => {
  let answer!: (response: Response) => void
  parseAnswer = () => new Promise((resolve) => (answer = resolve))
  await open()
  vi.useFakeTimers()
  read()

  await act(() => vi.advanceTimersByTimeAsync(3_900))
  expect(screen.queryByText(/AI trả lời hơi chậm/)).toBeNull()
  await act(() => vi.advanceTimersByTimeAsync(200))
  expect(screen.getByText(/AI trả lời hơi chậm/)).toBeInTheDocument()

  await act(async () => {
    answer(new Response(null, { status: 503 }))
    await vi.advanceTimersByTimeAsync(0)
  })
  expect(screen.getByText(/Chưa đọc được câu này/)).toBeInTheDocument()
  expect(screen.queryByText(/AI trả lời hơi chậm/)).toBeNull()
})

test('hỏi AI hay tìm ghế nhiều quá thì nói phải chờ bao lâu', async () => {
  parseAnswer = async () => tooMany()
  await open()
  read()
  expect(await screen.findByText(/Đã hỏi nhiều lần quá\. Chờ 40 giây/)).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Tìm ghế' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Đã tìm nhiều lần quá. Chờ 40 giây rồi bấm tìm lại.',
  )
})
