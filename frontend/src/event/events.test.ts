import { expect, test, vi } from 'vitest'
import { cinemaLayout } from '../venue/testLayout'
import { fetchSession } from './events'

test('ban tổ chức lưu sơ đồ giữa lúc tải trang thì không nhận sơ đồ mới kèm giá cũ', async () => {
  let revision = 1
  vi.stubGlobal('fetch', async (path: string) => {
    if (path.endsWith('/prices')) {
      return Response.json([{ seatId: 1, price: revision === 1 ? 50_000 : 90_000 }])
    }
    if (path.endsWith('/layout')) {
      // Sơ đồ được đọc ngay sau lúc lưu, các câu hỏi cùng đợt thì đã đọc xong từ trước.
      await Promise.resolve()
      revision = 2
      return Response.json({ ...cinemaLayout(1), revision })
    }
    return Response.json({})
  })

  const { layout, prices } = await fetchSession('1', new AbortController().signal)

  expect(layout.revision).toBe(2)
  expect(prices.get(1)).toBe(90_000)
})
