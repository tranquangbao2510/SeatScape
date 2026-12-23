/** Xem phòng 3D hay sơ đồ 2D. */
export type ViewMode = '3d' | '2d'

const KEY = 'seatscape.viewMode'

/** Nhớ lựa chọn cho lần sau, để máy yếu đã chọn sơ đồ thì khỏi phải tải 3D nữa. */
export function saveViewMode(mode: ViewMode) {
  try {
    localStorage.setItem(KEY, mode)
  } catch {
    // Trình duyệt chặn lưu trữ thì thôi, chỉ là lần sau phải chọn lại.
  }
}

export function loadViewMode(): ViewMode {
  try {
    return localStorage.getItem(KEY) === '2d' ? '2d' : '3d'
  } catch {
    return '3d'
  }
}
