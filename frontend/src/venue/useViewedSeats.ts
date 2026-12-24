import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useNavigationType } from 'react-router'
import type { CameFrom } from '../cameFrom'

/** Kèm theo mục lịch sử của lúc đang ngồi thử hay so sánh. */
type SeatedState = CameFrom & { viewedSeatIds?: readonly number[] }

const NONE: readonly number[] = []

/** Phần của địa chỉ nói link này mở ra là ngồi ở ghế nào. */
const VIEW = 'view'

function withoutView(search: string): string {
  const params = new URLSearchParams(search)
  params.delete(VIEW)
  // Dấu phẩy giữa các số ghế thì để nguyên cho dễ đọc.
  return params.toString().replaceAll('%2C', ',')
}

/**
 * Đang nhìn từ ghế nào: không ghế nào là toàn cảnh, một ghế là ngồi thử, hai ghế là so sánh. Rời toàn
 * cảnh thì thêm một mục vào lịch sử của trình duyệt, nên nút lùi là đứng dậy chứ không rời trang chọn
 * ghế.
 *
 * @param viewableIds các ghế được ngồi thử: đang chọn, hoặc do bạn bè gửi
 * @param linkedIds link vừa mở muốn ngồi sẵn ở ghế nào
 */
export function useViewedSeats(
  viewableIds: readonly number[],
  linkedIds: readonly number[] = NONE,
) {
  const navigate = useNavigate()
  const navigationType = useNavigationType()
  const { key, pathname, search, state } = useLocation()
  const seated = state as SeatedState | null
  const inHistory = seated?.viewedSeatIds ?? NONE
  const [viewedIds, setViewedIds] = useState(inHistory.length > 0 ? inHistory : linkedIds)
  const isSeated = viewedIds.length > 0
  const wasSeated = inHistory.length > 0
  /** Đang ở mục do link mở ra. Mục này không có toàn cảnh nằm trước để mà lùi. */
  const isLinkEntry = new URLSearchParams(search).has(VIEW)

  // Người dùng bấm lùi hay tiến thì đi theo lịch sử. Mục do chính `viewFrom` thêm vào thì đã biết rồi.
  const [lastKey, setLastKey] = useState(key)
  if (key !== lastKey) {
    setLastKey(key)
    if (navigationType === 'POP') setViewedIds(inHistory)
  }
  // Ghế đang ngồi thử vừa bị bỏ chọn, hay có người khác lấy, thì đứng dậy.
  if (viewedIds.some((id) => !viewableIds.includes(id))) setViewedIds(NONE)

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

  // Đứng dậy rồi thì bỏ ghế ngồi sẵn khỏi địa chỉ, để tải lại hay đăng nhập xong không bị đưa vào ghế nữa.
  useEffect(() => {
    if (isSeated || !isLinkEntry) return
    void navigate(
      { pathname, search: withoutView(search) },
      { state, replace: true, preventScrollReset: true },
    )
  }, [isSeated, isLinkEntry, pathname, search, state, navigate])

  /** Một ghế là ngồi thử, hai ghế là so sánh. */
  function viewFrom(...seatIds: [number] | [number, number]) {
    setViewedIds(seatIds)
    void navigate(
      { pathname, search: withoutView(search) },
      {
        // Trang ngay trước giờ là chính trang này, nên link về sự kiện không được lùi một bước nữa.
        state: { ...seated, isPrevious: false, viewedSeatIds: seatIds } satisfies SeatedState,
        replace: isSeated && !isLinkEntry,
        preventScrollReset: true,
      },
    )
  }

  return { viewedIds, viewFrom, standUp: () => setViewedIds(NONE) }
}
