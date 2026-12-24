import { useEffect, useRef, type ReactNode } from 'react'

/** Một màn chữ giữa các lần chọn ghế. */
export function Screen({ title, children }: { title: string; children: ReactNode }) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  // Nút vừa bấm đã mất, nên bàn phím và trình đọc màn hình đi tiếp từ đây.
  useEffect(() => titleRef.current?.focus(), [])
  return (
    <main className="study-screen">
      <h1 ref={titleRef} tabIndex={-1}>
        {title}
      </h1>
      {children}
    </main>
  )
}
