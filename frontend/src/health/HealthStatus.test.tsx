import { fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { HealthStatus } from './HealthStatus'

const up = {
  status: 'UP',
  database: 'UP',
  schemaVersion: '1',
  databaseTime: '2026-01-01T00:00:00Z',
}
const down = { status: 'DOWN', database: 'DOWN', schemaVersion: null, databaseTime: null }

test('báo đang chạy khi backend và database đều UP', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(up)))
  render(<HealthStatus />)
  expect(await screen.findByText(/đang chạy \(database phiên bản 1\)/)).toBeInTheDocument()
})

test('phân biệt database hỏng với backend không gọi được', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(down, { status: 503 })))
  render(<HealthStatus />)
  expect(await screen.findByText(/không hỏi được database/)).toBeInTheDocument()
})

test('bấm kiểm tra lại thì gọi lại và cập nhật kết quả', async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 502 }))
    .mockResolvedValue(Response.json(up))
  vi.stubGlobal('fetch', fetchMock)
  render(<HealthStatus />)
  expect(await screen.findByText(/Không gọi được backend/)).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra lại' }))

  expect(await screen.findByText(/đang chạy/)).toBeInTheDocument()
})

test('503 không phải từ API kiểm tra thì không báo là đang chạy', async () => {
  const other = Response.json({ error: 'Service Unavailable' }, { status: 503 })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(other))
  render(<HealthStatus />)
  expect(await screen.findByText(/Không gọi được backend/)).toBeInTheDocument()
})
