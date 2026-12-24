/** Chép chữ vào bộ nhớ tạm. Trả về `false` nếu trình duyệt không cho. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Trình duyệt chỉ cho dùng cách trên khi trang chạy HTTPS hoặc localhost. Mở bằng địa chỉ trong
    // mạng nhà, như lúc thử trên điện thoại, thì phải dùng cách cũ.
    return copyTheOldWay(text)
  }
}

function copyTheOldWay(text: string): boolean {
  const focused = document.activeElement
  const box = document.createElement('textarea')
  box.value = text
  // Khoá lại để bàn phím điện thoại không bật lên.
  box.readOnly = true
  box.className = 'visually-hidden'
  document.body.append(box)
  box.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    box.remove()
    if (focused instanceof HTMLElement) focused.focus()
  }
}
