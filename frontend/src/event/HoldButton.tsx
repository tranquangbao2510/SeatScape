import type { Sale } from './useSale'

type Props = {
  sale: Sale
  /** Bấm lúc chưa dùng được thì nói vì sao. */
  onRefuse: (reason: string) => void
}

/**
 * Nút chính của trang chọn ghế: giữ ghế, giữ được rồi thì đi trả tiền. Luôn nằm một chỗ, không bấm
 * được thì mờ đi.
 */
export function HoldButton({ sale, onRefuse }: Props) {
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
        if (!isEnabled) {
          if (!onSale) onRefuse('Suất này đã ngừng bán nên không giữ ghế được.')
          else if (selectedIds.length === 0) onRefuse('Hãy chọn ghế trước, rồi bấm nút này.')
          return
        }
        if (isHoldingSelection) sale.pay()
        else sale.holdSelection()
      }}
    >
      {label}
    </button>
  )
}
