import type { Sale } from './useSale'

/**
 * Chuyện vừa xảy ra với các ghế, ví dụ có người lấy mất. Nổi trên phần chân trang. Dòng alert có sẵn
 * từ đầu, vì nhiều trình đọc màn hình chỉ đọc khi chữ bên trong đổi.
 */
export function SaleNotice({ sale }: { sale: Sale }) {
  const { notice, closeNotice, isStale } = sale
  const text = notice ?? (isStale ? 'Mất kết nối, tình trạng ghế có thể đã cũ.' : null)
  return (
    <div className="sale-notice">
      <div className={text === null ? 'visually-hidden' : 'sale-notice-box'}>
        <p role="alert">{text}</p>
        {notice !== null && (
          <button type="button" onClick={closeNotice}>
            Đóng
          </button>
        )}
      </div>
    </div>
  )
}
