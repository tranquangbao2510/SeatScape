import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// jsdom không xếp trang nên không có ResizeObserver. Cỡ thật được kiểm tra ở e2e/map.spec.ts.
class NoLayoutObserver implements ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
globalThis.ResizeObserver = NoLayoutObserver
window.matchMedia = (media) =>
  Object.assign(new EventTarget(), { matches: false, media }) as MediaQueryList

afterEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  cleanup()
  vi.unstubAllGlobals()
})
