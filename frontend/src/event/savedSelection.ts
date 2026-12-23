const PREFIX = 'seatscape.selection.'
const key = (sessionId: number) => `${PREFIX}${sessionId}`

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

/**
 * Quên hết khi đăng xuất. Người đăng nhập sau trên cùng máy không nên thấy ghế của người trước, hay bị
 * báo là "vừa có người khác lấy" những ghế mình chưa từng chọn.
 */
export function forgetSelections() {
  try {
    for (const name of Object.keys(sessionStorage)) {
      if (name.startsWith(PREFIX)) sessionStorage.removeItem(name)
    }
  } catch {
    // Trình duyệt chặn lưu trữ thì cũng không có gì để quên.
  }
}
