import type { Sale } from './useSale'

/** Nút chính của trang chọn ghế. Luôn nằm một chỗ, không bấm được thì mờ đi. */
export function HoldButton({ sale }: { sale: Sale }) {
  const { selectedIds, onSale, hold, isHoldingSelection, needsLogin, isSending } = sale
  const canHold = onSale && !isSending && !isHoldingSelection && selectedIds.length > 0
  const label = isHoldingSelection
    ? 'Đang giữ ghế'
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
      aria-disabled={!canHold}
      onClick={() => {
        if (canHold) sale.holdSelection()
      }}
    >
      {label}
    </button>
  )
}
