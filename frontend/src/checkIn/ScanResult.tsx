import type { ReactNode } from 'react'
import { formatExactWhen, formatWhen } from '../format'
import { seatCode } from '../venue/seatSelection'
import type { CheckIn, ScannedTicket } from './checkIns'

type Verdict = { title: string; detail?: ReactNode }

const placeOf = ({ title, venueName, startsAt }: ScannedTicket) =>
  `${title}, ${formatWhen(startsAt)}, ${venueName}`

function verdictOf({ result, ticket }: CheckIn): Verdict {
  if (result === 'ADMITTED') {
    // Có người đang ở trong bằng chính vé này thì lần trả đó là sai, nên người ở cửa cần biết.
    const returnedAt = ticket!.returnedAt
    const detail = returnedAt
      ? `Vé này từng quét nhầm, được trả lại lúc ${formatExactWhen(returnedAt)}.`
      : undefined
    return { title: 'Vé hợp lệ, cho vào', detail }
  }
  if (result === 'ALREADY_USED') {
    return { title: 'Vé đã dùng', detail: `Đã vào lúc ${formatExactWhen(ticket!.usedAt!)}.` }
  }
  if (result === 'WRONG_SESSION') {
    return { title: 'Vé của suất khác', detail: `Vé này của ${placeOf(ticket!)}.` }
  }
  if (result === 'CANCELLED') {
    return {
      title: 'Vé đã bị huỷ',
      detail: `Đã huỷ và hoàn tiền lúc ${formatExactWhen(ticket!.cancelledAt!)}.`,
    }
  }
  return { title: 'Vé giả hoặc sai mã', detail: 'Không có vé nào mang mã này.' }
}

/** Kết quả của một lần quét. Phải đọc được từ xa một cánh tay, và không chỉ khác nhau ở màu. */
export function ScanResult({ checkIn }: { checkIn: CheckIn }) {
  const { title, detail } = verdictOf(checkIn)
  const { result, ticket } = checkIn
  const isAdmitted = result === 'ADMITTED'
  return (
    <div className={isAdmitted ? 'scan-result is-admitted' : 'scan-result'}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={isAdmitted ? 'M4 13l5 5L20 6' : 'M5 5l14 14M19 5L5 19'} />
      </svg>
      <h2>{title}</h2>
      {!isAdmitted && <p>Không cho vào.</p>}
      {ticket && (
        <p className="scan-seat">
          Ghế {seatCode(ticket.seat)} <span>Vé số {ticket.id}</span>
        </p>
      )}
      {detail && <p>{detail}</p>}
    </div>
  )
}
