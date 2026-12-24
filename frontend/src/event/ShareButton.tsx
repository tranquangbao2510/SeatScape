import { useEffect, useState } from 'react'
import { copyText } from './copyText'

const COPIED_MS = 3000

type Props = {
  /** Tên chương trình, để bảng chia sẻ của điện thoại ghi kèm. */
  title: string
  url: string
  /** Điện thoại có bảng chia sẻ riêng, gửi thẳng qua ứng dụng nhắn tin được. */
  isTouch: boolean
  onRefuse: (reason: string) => void
}

/** Gửi cho bạn bè link mở ra đúng các ghế và góc nhìn đang chọn. */
export function ShareButton({ title, url, isTouch, onRefuse }: Props) {
  /** Link vừa chép. Đổi ghế hay góc nhìn thì link đó cũ rồi, nút trở lại như đầu. */
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null)
  const isCopied = copiedUrl === url

  useEffect(() => {
    if (copiedUrl === null) return
    const timer = window.setTimeout(() => setCopiedUrl(null), COPIED_MS)
    return () => window.clearTimeout(timer)
  }, [copiedUrl])

  async function share() {
    if (isTouch && 'share' in navigator) {
      try {
        await navigator.share({ title, url })
        return
      } catch (error) {
        // Người dùng tự đóng bảng chia sẻ.
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    if (await copyText(url)) setCopiedUrl(url)
    else onRefuse('Trình duyệt không cho chép link. Hãy thử bằng trình duyệt khác.')
  }

  return (
    <>
      <button type="button" className="share-button" onClick={() => void share()}>
        {isCopied ? (
          <>
            Đã chép <span>link</span>
          </>
        ) : (
          <>
            Gửi <span>bạn bè</span>
          </>
        )}
      </button>
      <span aria-live="polite" className="visually-hidden">
        {isCopied && 'Đã chép link, dán vào tin nhắn để gửi.'}
      </span>
    </>
  )
}
