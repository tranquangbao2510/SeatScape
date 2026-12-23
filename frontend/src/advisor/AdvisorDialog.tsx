import { useEffect, useRef, useState, type FormEvent, type Ref } from 'react'
import { ApiError } from '../api'
import { formatWait } from '../format'
import { useLoaded } from '../useLoaded'
import type { TakenStatus } from '../venue/takenSeats'
import type { Seat } from '../venue/venueLayout'
import {
  fetchAdvice,
  fetchUnderstandsText,
  parseSentence,
  type SeatAdvice,
  type SeatWishes,
} from './advisor'
import { AdviceResult } from './AdviceResult'
import { WishFields } from './WishFields'
import {
  draftOf,
  EMPTY_DRAFT,
  formatBudget,
  isBlank,
  readDraft,
  type DraftProblems,
  type WishDraft,
} from './wishForm'

const MAX_SENTENCE = 500
/** Phần lớn câu được đọc xong trong một giây. Lâu hơn chừng này thì nói cho người dùng biết. */
const SLOW_AFTER_MS = 4_000

function explainSearch(error: unknown): string {
  if (error instanceof ApiError && error.status === 410) return 'Suất này đã ngừng bán.'
  if (error instanceof ApiError && error.status === 429) {
    return `Đã tìm nhiều lần quá. Chờ ${formatWait(error.retryAfter)} rồi bấm tìm lại.`
  }
  return 'Không gọi được máy chủ. Hãy bấm tìm lại lần nữa.'
}

type Props = {
  ref: Ref<HTMLDialogElement>
  sessionId: number
  maxSeats: number
  seatsById: ReadonlyMap<number, Seat>
  prices: ReadonlyMap<number, number>
  taken: ReadonlyMap<number, TakenStatus>
  /** Bấm vào một gợi ý. */
  onPick: (seats: Seat[]) => void
}

/**
 * Hộp tư vấn ghế. Gõ một câu thì AI điền giùm bộ lọc, còn tìm ghế thì luôn là việc của backend, nên
 * không có AI vẫn dùng được trọn vẹn. Đóng rồi mở lại thì mọi thứ còn nguyên.
 */
export function AdvisorDialog({
  ref,
  sessionId,
  maxSeats,
  seatsById,
  prices,
  taken,
  onPick,
}: Props) {
  const [understandsText] = useLoaded(fetchUnderstandsText, null)
  const [sentence, setSentence] = useState('')
  const [draft, setDraft] = useState(EMPTY_DRAFT)
  const [problems, setProblems] = useState<DraftProblems | null>(null)
  const [busy, setBusy] = useState<'reading' | 'searching' | null>(null)
  /** Chuyện vừa xảy ra với câu nói hay với lần tìm. */
  const [readingNote, setReadingNote] = useState<string | null>(null)
  const [isSlow, setIsSlow] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [found, setFound] = useState<{ wishes: SeatWishes; advice: SeatAdvice } | null>(null)
  /** Sửa bộ lọc giữa chừng thì câu trả lời cho bộ lọc cũ phải bỏ đi. */
  const latest = useRef(0)
  const wishesRef = useRef<HTMLFormElement>(null)

  // Đưa tới chỗ đầu tiên phải sửa. Trình đọc màn hình đọc luôn lời nhắc gắn với ô đó.
  useEffect(() => {
    if (!problems) return
    wishesRef.current?.querySelector<HTMLElement>('[aria-describedby$="problem"]')?.focus()
  }, [problems])

  useEffect(() => {
    if (busy !== 'reading') return
    const timer = setTimeout(() => setIsSlow(true), SLOW_AFTER_MS)
    return () => {
      clearTimeout(timer)
      setIsSlow(false)
    }
  }, [busy])

  // Rời trang giữa chừng thì thôi, không tìm tiếp.
  useEffect(
    () => () => {
      latest.current += 1
    },
    [],
  )

  /** Bỏ câu trả lời đang chờ. */
  function forget() {
    latest.current += 1
    setBusy(null)
  }

  function change(next: WishDraft) {
    forget()
    setDraft(next)
    setProblems(null)
    setFailure(null)
    setFound(null)
  }

  async function search(from: WishDraft) {
    change(from)
    const { wishes, problems } = readDraft(from, maxSeats)
    if (!wishes) {
      setProblems(problems)
      return
    }
    const turn = latest.current
    setBusy('searching')
    try {
      const advice = await fetchAdvice(sessionId, wishes)
      if (turn !== latest.current) return
      setFound({ wishes, advice })
    } catch (error) {
      if (turn !== latest.current) return
      setFailure(explainSearch(error))
    }
    setBusy(null)
  }

  async function read(event: FormEvent) {
    event.preventDefault()
    const text = sentence.trim()
    if (!text || busy) return
    change(draft)
    const turn = latest.current
    setReadingNote(null)
    setBusy('reading')
    try {
      const parsed = await parseSentence(text)
      if (turn !== latest.current) return
      if (isBlank(parsed)) {
        setBusy(null)
        setReadingNote(
          'Chưa thấy số người, số tiền hay chỗ bạn thích trong câu này. Hãy nói thêm một chút.',
        )
        return
      }
      setReadingNote('Đã điền bộ lọc theo câu của bạn. Chỗ nào chưa đúng thì sửa lại nhé.')
      await search(draftOf(parsed))
    } catch (error) {
      if (turn !== latest.current) return
      setBusy(null)
      setReadingNote(
        error instanceof ApiError && error.status === 429
          ? `Đã hỏi nhiều lần quá. Chờ ${formatWait(error.retryAfter)}, hoặc điền bộ lọc bên dưới.`
          : 'Chưa đọc được câu này. Hãy điền bộ lọc bên dưới, gợi ý vẫn đầy đủ như vậy.',
      )
    }
  }

  return (
    <dialog ref={ref} className="advisor" aria-labelledby="advisor-title">
      <form method="dialog" className="advisor-heading">
        <h2 id="advisor-title">Tư vấn ghế</h2>
        <button type="submit">Đóng</button>
      </form>

      {understandsText.kind === 'loaded' && understandsText.value && (
        <form className="advisor-sentence" onSubmit={read}>
          <label htmlFor="advisor-sentence">Bạn muốn ngồi sao?</label>
          <textarea
            id="advisor-sentence"
            rows={2}
            maxLength={MAX_SENTENCE}
            placeholder="Ví dụ: 3 người, tổng 1 triệu, ngồi giữa, đừng gần quá"
            value={sentence}
            aria-describedby="advisor-privacy"
            onChange={(event) => {
              setSentence(event.target.value)
              // Đang đọc câu cũ mà sửa câu thì đừng điền theo câu cũ nữa.
              if (busy === 'reading') forget()
            }}
            onKeyDown={(event) => {
              // Shift+Enter để xuống dòng. Đang gõ dấu tiếng Việt thì Enter chỉ để chốt chữ.
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }}
          />
          <button
            type="submit"
            className="primary"
            aria-disabled={busy !== null || !sentence.trim()}
          >
            {busy === 'reading' ? 'Đang đọc…' : 'Tìm theo câu này'}
          </button>
          <small id="advisor-privacy">
            Câu này được gửi cho Google Gemini để đọc hiểu, đừng ghi thông tin cá nhân.
          </small>
        </form>
      )}
      <p role="status" className="advisor-note">
        {isSlow
          ? 'AI trả lời hơi chậm. Chờ thêm vài giây, hoặc điền bộ lọc bên dưới.'
          : readingNote}
      </p>

      <form
        ref={wishesRef}
        className="advisor-wishes"
        // Tự báo lỗi bằng tiếng Việt, không dùng bong bóng của trình duyệt.
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (!busy) void search(draft)
        }}
      >
        <WishFields
          draft={draft}
          problems={problems}
          onChange={(part) => change({ ...draft, ...part })}
        />
        <button type="submit" className="primary" aria-disabled={busy !== null}>
          {busy === 'searching' ? 'Đang tìm…' : 'Tìm ghế'}
        </button>
      </form>

      <p role="alert" className="wish-problem">
        {failure}
      </p>
      <AdviceResult
        found={found}
        seatsById={seatsById}
        prices={prices}
        taken={taken}
        onPick={onPick}
        onFix={({ budget, ...rest }) =>
          void search({
            ...draft,
            ...rest,
            ...(budget != null && { budget: formatBudget(budget) }),
          })
        }
        onSearchAgain={() => void search(draft)}
      />
    </dialog>
  )
}
