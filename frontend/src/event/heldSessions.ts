/** Suất mà máy này vừa giữ ghế. Chỉ để biết phải hỏi backend về suất nào, không tin là còn giữ. */
export type HeldSession = { id: number; title: string }

/**
 * Lượt giữ hết lúc nào, theo đồng hồ máy này. Chỉ quên khi hết lượt, không quên khi backend nói là
 * không giữ: có thể người khác đang đăng nhập, còn người giữ thì lát nữa quay lại.
 */
type SavedSession = HeldSession & { until: number }

const KEY = 'seatscape.held'

export function loadHeldSessions(): SavedSession[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (!Array.isArray(saved)) return []
    // Dữ liệu này người dùng sửa được.
    return (saved as Partial<SavedSession | null>[]).flatMap((it) =>
      Number.isInteger(it?.id) && typeof it?.title === 'string' && Number(it.until) > Date.now()
        ? [{ id: it.id!, title: it.title, until: Number(it.until) }]
        : [],
    )
  } catch {
    return []
  }
}

/** Nhớ là đang giữ ghế của suất này, còn chừng này mili giây. */
export function saveHeldSession({ id, title }: HeldSession, msLeft: number) {
  const others = loadHeldSessions().filter((it) => it.id !== id)
  save([{ id, title, until: Date.now() + msLeft }, ...others])
}

/** Suất đã bị huỷ và người dùng đã được báo. */
export const forgetHeldSession = (id: number) =>
  save(loadHeldSessions().filter((it) => it.id !== id))

function save(sessions: SavedSession[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(sessions))
  } catch {
    // Trình duyệt chặn lưu trữ thì thôi, chỉ là không có dòng nhắc.
  }
}
