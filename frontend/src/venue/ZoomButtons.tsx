/** Bấm một lần thì hình to lên hay nhỏ đi mấy lần. */
const STEP = 1.6

type Props = {
  className: string
  /** Phóng to, thu nhỏ cái gì, cho trình đọc màn hình. */
  label: string
  onZoom: (factor: number) => void
}

export function ZoomButtons({ className, label, onZoom }: Props) {
  return (
    <div className={`zoom-buttons ${className}`} role="group" aria-label={label}>
      <button type="button" aria-label="Phóng to" onClick={() => onZoom(STEP)}>
        +
      </button>
      <button type="button" aria-label="Thu nhỏ" onClick={() => onZoom(1 / STEP)}>
        −
      </button>
    </div>
  )
}
