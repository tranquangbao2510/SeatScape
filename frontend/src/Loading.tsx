/**
 * Trang đang tải dữ liệu. Các thanh xám nằm ở `SiteLayout` chứ không ở đây: hỏi xem ai đang đăng nhập
 * rồi mới tải dữ liệu của trang là hai lần chờ, mà người dùng chỉ thấy một màn chờ đứng yên.
 */
export function Loading() {
  return (
    <main className="loading" aria-busy="true">
      <p className="visually-hidden">Đang tải…</p>
    </main>
  )
}
