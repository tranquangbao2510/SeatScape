import { useId, type WheelEvent } from 'react'
import type { RowEnds } from './plan'
import { fieldsOf, type FieldName, type ZoneForm, type ZoneProblems } from './zoneForm'

const ROW_ENDS: { value: RowEnds; label: string }[] = [
  { value: 'OPEN', label: 'Ra được cả hai đầu' },
  { value: 'LEFT_BLOCKED', label: 'Đầu bên trái bị chặn' },
  { value: 'RIGHT_BLOCKED', label: 'Đầu bên phải bị chặn' },
  { value: 'BOTH_BLOCKED', label: 'Cả hai đầu bị chặn' },
]

type Props = {
  zone: ZoneForm
  problems: ZoneProblems
  seatCount: number | null
  isOpen: boolean
  onOpen: (isOpen: boolean) => void
  onChange: (change: Partial<ZoneForm>) => void
  /** Bỏ trống khi đây là khu duy nhất. */
  onRemove?: () => void
}

/** Các ô chỉnh một khu ghế. */
export function ZoneFields(props: Props) {
  const { zone, problems, seatCount, isOpen, onOpen, onChange, onRemove } = props
  const id = useId()
  const isBroken = Object.keys(problems).length > 0

  const input = (name: FieldName, label: string, attributes: object = {}) => {
    const problem = problems[name]
    return (
      <div className="zone-field" key={name}>
        <label htmlFor={`${id}-${name}`}>{label}</label>
        <input
          id={`${id}-${name}`}
          autoComplete="off"
          value={zone[name]}
          aria-invalid={problem !== undefined}
          aria-describedby={problem && `${id}-${name}-problem`}
          onChange={(event) => onChange({ [name]: event.target.value })}
          {...attributes}
        />
        {problem && (
          <small id={`${id}-${name}-problem`} className="zone-problem">
            {problem}
          </small>
        )}
      </div>
    )
  }
  const numberInput = ({ name, label, min, max, step }: ReturnType<typeof fieldsOf>[number]) =>
    // Giá vé bấm mũi tên thì nhảy mười nghìn, nhưng gõ số lẻ vẫn được.
    input(name, label, {
      type: 'number',
      min,
      max,
      step: name === 'price' ? 10_000 : step,
      // Lăn chuột để cuộn trang mà con trỏ còn trong ô thì trình duyệt đổi luôn số trong ô.
      onWheel: (event: WheelEvent<HTMLInputElement>) => event.currentTarget.blur(),
    })

  const fields = fieldsOf(zone)
  return (
    <details
      className="zone"
      open={isOpen}
      onToggle={(event) => {
        // Đóng mở phần "Khoảng cách và độ cao" bên trong không phải là đóng mở khu.
        if (event.target === event.currentTarget) onOpen(event.currentTarget.open)
      }}
    >
      <summary>
        {zone.name.trim() || 'Khu chưa có tên'}
        {isBroken ? (
          <span className="zone-problem"> có chỗ cần sửa</span>
        ) : (
          seatCount !== null && <span> {seatCount.toLocaleString('vi-VN')} ghế</span>
        )}
      </summary>
      <div className="zone-grid">
        {input('name', 'Tên khu')}
        <div className="zone-field">
          <label htmlFor={`${id}-shape`}>Kiểu hàng ghế</label>
          <select
            id={`${id}-shape`}
            value={zone.shape}
            onChange={(event) => onChange({ shape: event.target.value as ZoneForm['shape'] })}
          >
            <option value="STRAIGHT">Thẳng</option>
            <option value="ARC">Cong quanh sân khấu</option>
          </select>
        </div>
        {fields.filter((field) => !field.isDetail).map(numberInput)}
        <div className="zone-field">
          <label htmlFor={`${id}-ends`}>Hai đầu hàng</label>
          <select
            id={`${id}-ends`}
            value={zone.rowEnds}
            aria-describedby={`${id}-sides`}
            onChange={(event) => onChange({ rowEnds: event.target.value as RowEnds })}
          >
            {ROW_ENDS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <details>
        <summary>Khoảng cách và độ cao</summary>
        <div className="zone-grid">{fields.filter((field) => field.isDetail).map(numberInput)}</div>
      </details>
      <p id={`${id}-sides`}>
        Trái, phải tính theo hướng ngồi nhìn lên sân khấu.
        {zone.shape === 'STRAIGHT' && ' Lệch sang phải số âm là sang trái.'} Đầu hàng sát hàng rào
        hay sát khu khác thì chọn là bị chặn.
      </p>
      {onRemove && (
        <button type="button" onClick={onRemove}>
          Xoá khu này
        </button>
      )}
    </details>
  )
}
