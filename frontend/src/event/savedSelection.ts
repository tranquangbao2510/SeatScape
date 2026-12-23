const key = (sessionId: number) => `seatscape.selection.${sessionId}`

/**
 * Nhớ các ghế đang chọn trong tab này, để tải lại trang hay rời đi đăng nhập rồi quay lại thì không
 * phải chọn lại từ đầu.
 */
export function saveSelection(sessionId: number, seatIds: readonly number[]) {
  try {
    sessionStorage.setItem(key(sessionId), JSON.stringify(seatIds))
  } catch {
    // Trình duyệt chặn lưu trữ thì thôi, chỉ là phải chọn lại.
  }
}

/** Dữ liệu này người dùng sửa được, nên chỉ nhận những gì đúng là số, mỗi số một lần. */
export function loadSelection(sessionId: number): number[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(key(sessionId)) ?? '[]')
    return Array.isArray(saved) ? [...new Set(saved.filter((id) => Number.isInteger(id)))] : []
  } catch {
    return []
  }
}
