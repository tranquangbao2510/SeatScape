import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router'
import type { CameFrom } from '../cameFrom'

/** Kèm theo mục lịch sử của lúc đang ngồi thử. */
type SeatedState = CameFrom & { viewedSeatId?: number }

/**
 * Ghế đang ngồi thử. Ngồi xuống thì thêm một mục vào lịch sử của trình duyệt, nên nút lùi là đứng dậy
 * chứ không rời trang chọn ghế.
 */
export function useViewedSeat(selectedIds: readonly number[]) {
  const navigate = useNavigate()
  const navigationType = useNavigationType()
  const { key, pathname, state } = useLocation()
  const seated = state as SeatedState | null
  const inHistory = seated?.viewedSeatId ?? null
  const [viewedId, setViewedId] = useState(inHistory)

  // Người dùng bấm lùi hay tiến thì đi theo lịch sử. Mục do chính `sitAt` thêm vào thì đã biết rồi.
  const [lastKey, setLastKey] = useState(key)
  if (key !== lastKey) {
    setLastKey(key)
    if (navigationType === 'POP') setViewedId(inHistory)
  }
  // Ghế đang ngồi thử vừa bị bỏ chọn, hay có người khác lấy, thì đứng dậy.
  if (viewedId !== null && !selectedIds.includes(viewedId)) setViewedId(null)

  /** Đã lùi khỏi mục nào rồi, để StrictMode chạy hiệu ứng hai lần cũng không lùi hai bước. */
  const leftKeyRef = useRef<string>(null)
  useEffect(() => {
    // Bấm tiến để ngồi lại đúng mục cũ, rồi đứng dậy, thì vẫn phải lùi thêm lần nữa.
    if (viewedId !== null) leftKeyRef.current = null
    if (viewedId !== null || inHistory === null || leftKeyRef.current === key) return
    leftKeyRef.current = key
    void navigate(-1)
  }, [viewedId, inHistory, key, navigate])

  function sitAt(seatId: number) {
    setViewedId(seatId)
    void navigate(pathname, {
      // Trang ngay trước giờ là chính trang này, nên link về sự kiện không được lùi một bước nữa.
      state: { ...seated, isPrevious: false, viewedSeatId: seatId } satisfies SeatedState,
      replace: viewedId !== null,
      preventScrollReset: true,
    })
  }

  return { viewedId, sitAt, standUp: () => setViewedId(null) }
}
