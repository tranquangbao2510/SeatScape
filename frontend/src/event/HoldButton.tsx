import type { Sale } from './useSale'

/**
 * Nút chính của trang chọn ghế: giữ ghế, giữ được rồi thì đi trả tiền. Luôn nằm một chỗ, không bấm
 * được thì mờ đi.
 */
export function HoldButton({ sale }: { sale: Sale }) {
  const { selectedIds, onSale, hold, isHoldingSelection, needsLogin, isSending } = sale
  const isEnabled = onSale && !isSending && selectedIds.length > 0
  const label = isHoldingSelection
    ? 'Thanh toán'
    : hold
      ? 'Đổi sang ghế này'
      : needsLogin
        ? 'Đăng nhập để giữ ghế'
        : 'Giữ ghế'
  return (
    <button
      type="button"
      className="primary"
      // Không dùng disabled: nút vừa bấm mà bị khoá thì người dùng bàn phím mất chỗ đang đứng.
      aria-disabled={!isEnabled}
      onClick={() => {
        if (!isEnabled) return
        if (isHoldingSelection) sale.pay()
        else sale.holdSelection()
      }}
    >
      {label}
    </button>
  )
}
