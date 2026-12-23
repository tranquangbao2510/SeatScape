/** Suất mà máy này vừa giữ ghế. Chỉ để biết phải hỏi backend về suất nào, không tin là còn giữ. */
export type HeldSession = { id: number; title: string }

const KEY = 'seatscape.held'

export function loadHeldSessions(): HeldSession[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(saved)) return []
    // Dữ liệu này người dùng sửa được.
    return (saved as Partial<HeldSession | null>[]).flatMap((it) =>
      Number.isInteger(it?.id) && typeof it?.title === 'string'
        ? [{ id: it.id!, title: it.title }]
        : [],
    )
  } catch {
    return []
  }
}

/** Nhớ hoặc quên một suất, tuỳ còn giữ ghế của suất đó không. */
export function saveHeldSession({ id, title }: HeldSession, isHolding: boolean) {
  const saved = loadHeldSessions()
  const others = saved.filter((it) => it.id !== id)
  if (!isHolding && others.length === saved.length) return
  try {
    localStorage.setItem(KEY, JSON.stringify(isHolding ? [{ id, title }, ...others] : others))
  } catch {
    // Trình duyệt chặn lưu trữ thì thôi, chỉ là không có dòng nhắc.
  }
}
