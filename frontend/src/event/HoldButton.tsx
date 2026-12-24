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
  const { selectedIds, onSale, hasEnded, hold, isHoldingSelection, needsLogin, isSending } = sale
  // Chưa mở bán thì vẫn đăng nhập trước được, để tới giờ chỉ còn việc giữ ghế.
  const isReady = onSale || (needsLogin && !hasEnded)
  const isEnabled = isReady && !isSending && selectedIds.length > 0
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
          if (hasEnded) onRefuse('Suất này đã ngừng bán nên không giữ ghế được.')
          else if (!isReady)
            onRefuse('Chưa tới giờ mở bán. Cứ chọn ghế trước, tới giờ thì bấm nút này.')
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
