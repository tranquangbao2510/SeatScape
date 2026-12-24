import { useState, type ChangeEvent, type SubmitEvent } from 'react'
import { readQrFromPhoto } from './readQr'

type Props = { isChecking: boolean; onCode: (code: string) => void }

/** Các cách soát vé không cần camera của trang: gõ mã, máy quét cầm tay, hoặc một tấm ảnh. */
export function CodeForm({ isChecking, onCode }: Props) {
  const [code, setCode] = useState('')
  const [photo, setPhoto] = useState<'none' | 'reading' | 'unreadable'>('none')

  function submit(event: SubmitEvent) {
    event.preventDefault()
    if (isChecking || code.trim() === '') return
    onCode(code)
    // Trống sẵn để máy quét cầm tay gõ vé tiếp theo vào.
    setCode('')
  }

  async function readPhoto({ target }: ChangeEvent<HTMLInputElement>) {
    const file = target.files?.[0]
    // Để chọn lại đúng tấm ảnh đó vẫn được tính là chọn.
    target.value = ''
    if (!file) return
    setPhoto('reading')
    const found = await readQrFromPhoto(file)
    setPhoto(found === null ? 'unreadable' : 'none')
    if (found !== null) onCode(found)
  }

  return (
    <div className="code-form">
      <form onSubmit={submit}>
        <label htmlFor="ticket-code">Mã vé</label>
        <div>
          <input
            id="ticket-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            aria-describedby="ticket-code-hint"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
          <button type="submit" aria-disabled={isChecking}>
            Kiểm tra
          </button>
        </div>
        <p id="ticket-code-hint">
          Là dòng chữ dưới mã QR. Máy quét cầm tay cũng quét thẳng vào ô này được.
        </p>
      </form>
      <label className="button photo-button">
        {photo === 'reading' ? 'Đang đọc ảnh…' : 'Chụp hoặc chọn ảnh mã QR'}
        {/* capture: điện thoại mở thẳng ứng dụng camera, dùng được cả khi trang không mở bằng https. */}
        <input
          className="visually-hidden"
          type="file"
          accept="image/*"
          capture="environment"
          disabled={isChecking || photo === 'reading'}
          onChange={(event) => void readPhoto(event)}
        />
      </label>
      {photo === 'unreadable' && (
        <p role="alert">Không thấy mã QR nào trong ảnh. Hãy chụp gần và rõ hơn.</p>
      )}
    </div>
  )
}
