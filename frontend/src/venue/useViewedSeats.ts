import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router'
import type { CameFrom } from '../cameFrom'

/** Kèm theo mục lịch sử của lúc đang ngồi thử hay so sánh. */
type SeatedState = CameFrom & { viewedSeatIds?: readonly number[] }

const NONE: readonly number[] = []

/**
 * Đang nhìn từ ghế nào: không ghế nào là toàn cảnh, một ghế là ngồi thử, hai ghế là so sánh. Rời toàn
 * cảnh thì thêm một mục vào lịch sử của trình duyệt, nên nút lùi là đứng dậy chứ không rời trang chọn
 * ghế.
 */
export function useViewedSeats(selectedIds: readonly number[]) {
  const navigate = useNavigate()
  const navigationType = useNavigationType()
  const { key, pathname, state } = useLocation()
  const seated = state as SeatedState | null
  const inHistory = seated?.viewedSeatIds ?? NONE
  const [viewedIds, setViewedIds] = useState(inHistory)
  const isSeated = viewedIds.length > 0
  const wasSeated = inHistory.length > 0

  // Người dùng bấm lùi hay tiến thì đi theo lịch sử. Mục do chính `viewFrom` thêm vào thì đã biết rồi.
  const [lastKey, setLastKey] = useState(key)
  if (key !== lastKey) {
    setLastKey(key)
    if (navigationType === 'POP') setViewedIds(inHistory)
  }
  // Ghế đang ngồi thử vừa bị bỏ chọn, hay có người khác lấy, thì đứng dậy.
  if (viewedIds.some((id) => !selectedIds.includes(id))) setViewedIds(NONE)

  /** Đã lùi khỏi mục nào rồi, để StrictMode chạy hiệu ứng hai lần cũng không lùi hai bước. */
  const leftKeyRef = useRef<string>(null)
  useEffect(() => {
    if (isSeated || !wasSeated) {
      // Bấm tiến để về lại đúng mục cũ, rồi đứng dậy hay ghế đã mất, thì vẫn phải lùi thêm lần nữa.
      leftKeyRef.current = null
      return
    }
    if (leftKeyRef.current === key) return
    leftKeyRef.current = key
    void navigate(-1)
  }, [isSeated, wasSeated, key, navigate])

  /** Một ghế là ngồi thử, hai ghế là so sánh. */
  function viewFrom(...seatIds: [number] | [number, number]) {
    setViewedIds(seatIds)
    void navigate(pathname, {
      // Trang ngay trước giờ là chính trang này, nên link về sự kiện không được lùi một bước nữa.
      state: { ...seated, isPrevious: false, viewedSeatIds: seatIds } satisfies SeatedState,
      replace: isSeated,
      preventScrollReset: true,
    })
  }

  return { viewedIds, viewFrom, standUp: () => setViewedIds(NONE) }
}
