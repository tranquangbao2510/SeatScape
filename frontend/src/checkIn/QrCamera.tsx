import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { readQrFromVideo } from './readQr'

type Props = {
  /** Đang hiện kết quả của vé trước thì chưa đọc vé sau. */
  isPaused: boolean
  onCode: (code: string) => void
}

const PROBLEMS = {
  insecure:
    'Trình duyệt chỉ cho dùng camera khi trang mở bằng https hoặc ngay trên máy đang chạy app.',
  denied: 'Trang này chưa được phép dùng camera. Hãy cho phép ở thanh địa chỉ rồi thử lại.',
  missing: 'Máy này không có camera.',
  broken: 'Không mở được camera. Có thể ứng dụng khác đang dùng nó.',
}
type Status = 'starting' | 'on' | keyof typeof PROBLEMS

const LOOK_EVERY_MS = 100

/** Vé phải rời khỏi hình chừng này thì đưa lại mới tính là quét lần nữa. */
const GONE_AFTER_MS = 1000

async function openCamera(): Promise<MediaStream> {
  // Là hàm async để thiếu `mediaDevices` thì cũng thành một lần mở hỏng, không làm sập trang.
  return navigator.mediaDevices.getUserMedia({
    // Điện thoại thì lấy camera sau. Laptop chỉ có một camera thì lấy cái đó.
    video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
  })
}

function problemOf(error: unknown): Status {
  // Trang mở qua http từ máy khác thì trình duyệt giấu hẳn `mediaDevices`.
  if (!window.isSecureContext) return 'insecure'
  // Tuỳ trình duyệt, lỗi của camera có thể không phải là `Error`.
  const name = (error as { name?: unknown } | null)?.name
  if (name === 'NotAllowedError') return 'denied'
  if (name === 'NotFoundError') return 'missing'
  return 'broken'
}

const close = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop())

/** Hình từ camera, tự đọc mã QR nào lọt vào hình. */
export function QrCamera({ isPaused, onCode }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  /**
   * Các mã đã quét từ lần gần nhất không có mã nào trong hình. Nhớ hết chứ không chỉ mã sau cùng: hai vé
   * cùng nằm trong hình thì mỗi lần đọc ra một vé, vé đầu sẽ bị quét lại và báo nhầm là đã dùng.
   */
  const scannedRef = useRef({ codes: new Set<string>(), seenAt: 0 })
  const [status, setStatus] = useState<Status>('starting')
  const [attempt, setAttempt] = useState(0)
  const [isSameTicket, setIsSameTicket] = useState(false)

  useEffect(() => {
    const video = videoRef.current!
    let isGone = false
    let stream: MediaStream | null = null
    openCamera().then(
      (opened) => {
        if (isGone) return close(opened)
        stream = opened
        opened.getVideoTracks()[0]?.addEventListener('ended', () => setStatus('broken'))
        video.srcObject = opened
        setStatus('on')
      },
      (error: unknown) => {
        if (!isGone) setStatus(problemOf(error))
      },
    )
    return () => {
      isGone = true
      if (stream) close(stream)
      video.srcObject = null
    }
  }, [attempt])

  const report = useEffectEvent(onCode)
  useEffect(() => {
    if (status !== 'on' || isPaused) return
    const scanned = scannedRef.current
    // Bấm quét tiếp mà vé vừa rồi còn trước camera thì không quét lại nó, kẻo báo nhầm là vé đã dùng.
    scanned.seenAt = performance.now()
    let timer = setTimeout(look, LOOK_EVERY_MS)

    function look() {
      const code = readQrFromVideo(videoRef.current!)
      const now = performance.now()
      if (now - scanned.seenAt >= GONE_AFTER_MS) scanned.codes.clear()
      if (code !== null) scanned.seenAt = now
      if (code !== null && !scanned.codes.has(code)) {
        scanned.codes.add(code)
        setIsSameTicket(false)
        report(code)
        return
      }
      if (code !== null) setIsSameTicket(true)
      else if (scanned.codes.size === 0) setIsSameTicket(false)
      timer = setTimeout(look, LOOK_EVERY_MS)
    }
    return () => clearTimeout(timer)
  }, [status, isPaused])

  function retry() {
    setStatus('starting')
    setAttempt((n) => n + 1)
  }

  return (
    <div className="qr-camera">
      {/* playsInline: không có thì iPhone mở hình ra toàn màn hình. */}
      <video ref={videoRef} autoPlay muted playsInline aria-label="Hình từ camera" />
      {status === 'starting' && <p>Đang mở camera…</p>}
      {status === 'on' && (
        <p className="qr-hint">
          {isSameTicket
            ? 'Vé này vừa quét rồi. Muốn quét lại thì đưa ra khỏi hình rồi đưa vào.'
            : 'Đưa mã QR trên vé vào hình.'}
        </p>
      )}
      {status !== 'starting' && status !== 'on' && (
        <div role="alert">
          <p>{PROBLEMS[status]} Vẫn soát được bằng hai cách bên dưới.</p>
          {status !== 'insecure' && (
            <button type="button" onClick={retry}>
              Thử lại
            </button>
          )}
        </div>
      )}
    </div>
  )
}
