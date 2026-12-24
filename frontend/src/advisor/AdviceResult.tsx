import { useLayoutEffect, useRef } from 'react'
import type { TakenStatus } from '../venue/takenSeats'
import type { Seat } from '../venue/venueLayout'
import type { SeatAdvice, SeatWishes } from './advisor'
import { explainOption, explainProblem, groupName, inSentence, optionTitle } from './explain'

type Props = {
  found: { wishes: SeatWishes; advice: SeatAdvice } | null
  seatsById: ReadonlyMap<number, Seat>
  prices: ReadonlyMap<number, number>
  taken: ReadonlyMap<number, TakenStatus>
  onPick: (seats: Seat[]) => void
  onFix: (change: Partial<Pick<SeatWishes, 'budget' | 'mustSitTogether'>>) => void
  onSearchAgain: () => void
}

/** Các gợi ý, hoặc vì sao không có gợi ý nào. */
export function AdviceResult({
  found,
  seatsById,
  prices,
  taken,
  onPick,
  onFix,
  onSearchAgain,
}: Props) {
  const ref = useRef<HTMLDivElement>(null)
  // Kết quả nằm dưới bộ lọc, màn hình thấp thì không thấy là đã tìm xong. Người dùng bàn phím và
  // trình đọc màn hình cũng đi tiếp từ đây, vì nút vừa bấm có thể đã biến mất.
  useLayoutEffect(() => {
    if (!found) return
    ref.current?.focus({ preventScroll: true })
    ref.current?.scrollIntoView({ block: 'start' })
  }, [found])

  if (!found) return null
  const { wishes, advice } = found
  const problem = advice.problem && explainProblem(advice.problem, wishes)
  // Ban tổ chức vừa thêm ghế mà trang chưa kịp tải sơ đồ mới thì chưa biết tên và điểm của ghế đó.
  const options = advice.options.filter(({ seatIds }) => seatIds.every((id) => seatsById.has(id)))
  return (
    <section ref={ref} className="advice" tabIndex={-1} aria-label="Gợi ý ghế">
      {problem && (
        <>
          <p>{problem.text}</p>
          <div className="advice-fixes">
            {problem.fixes.map(({ label, change }) => (
              <button key={label} type="button" onClick={() => onFix(change)}>
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      {options.length < advice.options.length && (
        <>
          <p>Sơ đồ ghế vừa được đổi. Chờ vài giây cho trang tải sơ đồ mới rồi tìm lại.</p>
          <button type="button" onClick={onSearchAgain}>
            Tìm lại
          </button>
        </>
      )}
      {options.length > 0 && (
        <ol>
          {options.map((option) => {
            const seats = option.seatIds.flatMap((id) => seatsById.get(id) ?? [])
            // Trong lúc đang đọc các gợi ý thì người khác vẫn mua được ghế.
            const isGone = option.seatIds.some((id) => taken.has(id))
            const name = groupName(seats)
            const title = optionTitle(option, wishes, prices)
            return (
              <li key={option.seatIds.join()}>
                {title && <p className="advice-title">{title}</p>}
                <h3>{name}</h3>
                {explainOption(option, seats, prices, options[0]!).map((line) => (
                  <p key={line}>{line}</p>
                ))}
                <p className="wish-problem" role="alert">
                  {isGone && `Vừa có người khác lấy ${inSentence(name)}.`}
                </p>
                {/* Một nút đổi việc chứ không phải hai nút, để người đang đứng ở đó không bị mất chỗ. */}
                <button
                  type="button"
                  className={isGone ? undefined : 'advice-pick'}
                  aria-label={isGone ? undefined : `Xem chỗ này: ${name}`}
                  onClick={isGone ? onSearchAgain : () => onPick(seats)}
                >
                  {isGone ? 'Tìm lại' : 'Xem chỗ này'}
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
