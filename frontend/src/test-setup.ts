import '@testing-library/jest-dom/vitest'
import { cleanup, configure, getConfig } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Chữ vừa hiện ra thì effect của React có thể chưa chạy, nút chưa hoạt động hẳn. Máy bận thì test bấm
// quá sớm rồi rớt, nên chờ React làm xong việc đang xếp hàng.
const { setImmediate: nextTurn } = globalThis as unknown as {
  setImmediate: (run: () => void) => void
}
const { asyncWrapper } = getConfig()
configure({
  asyncWrapper: async (work) => {
    const result = await asyncWrapper(work)
    for (let i = 0; i < 2; i++) await new Promise<void>((resolve) => nextTurn(resolve))
    return result
  },
})

// jsdom không xếp trang nên không có ResizeObserver. Cỡ thật được kiểm tra ở e2e/map.spec.ts.
class NoLayoutObserver implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = NoLayoutObserver
// jsdom chưa có hộp thoại modal. Nhốt con trỏ trong hộp và đóng bằng Esc được thử ở e2e.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
  this.dispatchEvent(new Event('close'))
}
Element.prototype.scrollIntoView = () => {}
window.matchMedia = (media) =>
  Object.assign(new EventTarget(), { matches: false, media }) as MediaQueryList

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  cleanup()
  vi.unstubAllGlobals()
})
