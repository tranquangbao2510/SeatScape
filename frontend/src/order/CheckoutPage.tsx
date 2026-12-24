import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { fetchAccount, useAccount } from '../account/account'
import { ApiError } from '../api'
import { BackLink } from '../BackLink'
import { Countdown } from '../event/Countdown'
import { fetchSession, type SessionData } from '../event/events'
import { fetchAvailability, hasEnded, type Hold } from '../event/holds'
import { mustQueue } from '../event/queue'
import { saveSelection } from '../event/savedSelection'
import { SessionCancelled } from '../event/SessionCancelled'
import { Poster } from '../event/Poster'
import { artOf } from '../event/posters/art'
import { formatMoney, formatWhen } from '../format'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import { seatCode } from '../venue/seatSelection'
import { DiscountForm } from './DiscountForm'
import { explainDiscount, type Offer } from './discounts'
import { buy, newPaymentKey, type SimulatedPayment } from './orders'

const PAYMENTS: { value: SimulatedPayment; label: string }[] = [
  { value: 'SUCCESS', label: 'Thanh toán thành công' },
  { value: 'DECLINED', label: 'Bị ngân hàng từ chối' },
  { value: 'TIMED_OUT', label: 'Quá thời gian thanh toán' },
]

const CLOSED = 'Suất này đã ngừng bán'
const NOT_HOLDING = 'Bạn không giữ ghế nào của suất này'
const LOST = 'Các ghế này không còn được giữ cho bạn'

/** Suất có thể bị huỷ trong lúc đang trả tiền, nên cứ chừng này lại hỏi một lần. */
const ASK_EVERY_MS = 10_000

/**
 * Hỏi kèm ai đang đăng nhập: vừa đăng xuất ở tab khác thì backend chỉ nói là không giữ ghế nào, chứ
 * không báo lỗi.
 */
const fetchCheckout = async (id: string, signal: AbortSignal) => {
  const [data, account] = await Promise.all([
    // Suất có hàng chờ mà không còn giữ ghế thì backend không cho xem ghế nữa.
    fetchSession(id, signal).catch((error: unknown) => {
      if (mustQueue(error)) return null
      throw error
    }),
    fetchAccount(),
  ])
  return { data, account }
}

/** Trả tiền cho các ghế đang giữ của một suất. */
export function CheckoutPage() {
  const { id } = useParams<'id'>()
  const [checkout, retry] = useLoaded(fetchCheckout, id!)
  const { setAccount } = useAccount()
  const account = checkout.kind === 'loaded' ? checkout.value.account : undefined
  usePageTitle('Thanh toán')

  // Đã đăng xuất thì RequireAccount tự đưa tới trang đăng nhập rồi quay lại đây.
  useEffect(() => {
    if (account !== undefined) setAccount(account)
  }, [account, setAccount])

  if (checkout.kind === 'failed') {
    return <LoadFailed what="suất diễn" error={checkout.error} onRetry={retry} />
  }
  if (checkout.kind === 'loading' || !account) {
    return <Loading />
  }
  const { data } = checkout.value
  if (!data) return <NothingToPay sessionId={Number(id)} reason={NOT_HOLDING} />
  const { session, availability } = data
  if (session.cancelReason !== null) return <SessionCancelled session={session} />
  if (hasEnded(availability)) return <NothingToPay sessionId={session.id} reason={CLOSED} />
  return availability.myHold ? (
    <Checkout key={session.id} data={data} hold={availability.myHold} onClosed={retry} />
  ) : (
    <NothingToPay sessionId={session.id} reason={NOT_HOLDING} />
  )
}

type CheckoutProps = {
  data: SessionData
  hold: Hold
  /** Suất vừa ngừng bán. Tải lại để biết là đã diễn hay bị huỷ. */
  onClosed: () => void
}

function Checkout({ data, hold, onClosed }: CheckoutProps) {
  const { session, layout, prices } = data
  const { setAccount, refreshAccount } = useAccount()
  const navigate = useNavigate()
  const [endsAt, setEndsAt] = useState(() => performance.now() + hold.msLeft)
  const [payment, setPayment] = useState<SimulatedPayment>('SUCCESS')
  const [typedCode, setTypedCode] = useState('')
  const [offer, setOffer] = useState<Offer | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  /** Đã gửi mà chưa biết kết quả. Có thể đã mua được rồi, nên hết giờ cũng vẫn cho hỏi lại. */
  const [isUnknown, setIsUnknown] = useState(false)
  /** Vì sao không trả tiền được nữa. `null` là vẫn còn được. */
  const [ended, setEnded] = useState<string | null>(null)
  // Chưa biết chắc kết quả thì lần sau vẫn dùng mã này, để không bao giờ mua hai lần.
  const keyRef = useRef<string>(null)
  const hasLeftRef = useRef(false)

  useEffect(() => {
    hasLeftRef.current = false
    return () => {
      hasLeftRef.current = true
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(
      () => setEnded((reason) => reason ?? 'Đã hết giờ giữ ghế'),
      endsAt - performance.now(),
    )
    return () => window.clearTimeout(timer)
  }, [endsAt])

  // Hỏi backend xem còn giữ ghế không. Máy ngủ thì đồng hồ ở đây có thể đứng, nên mở ra lại là hỏi ngay.
  useEffect(() => {
    if (isSending || isUnknown) return
    const controller = new AbortController()
    const check = async () => {
      if (document.hidden) return
      const next = await fetchAvailability(session.id, controller.signal).catch((error: unknown) =>
        mustQueue(error) ? 'mustQueue' : null,
      )
      if (!next || controller.signal.aborted) return
      if (next === 'mustQueue' || !next.myHold) {
        // Đã đăng xuất ở tab khác thì RequireAccount đưa tới trang đăng nhập, không phải mất ghế.
        const account = await refreshAccount().catch(() => undefined)
        if (account === null || controller.signal.aborted) return
      }
      if (next === 'mustQueue') setEnded(LOST)
      else if (hasEnded(next)) onClosed()
      else if (next.myHold?.seatIds.join() !== hold.seatIds.join()) setEnded(LOST)
      else setEndsAt(performance.now() + next.myHold.msLeft)
    }
    const timer = window.setInterval(check, ASK_EVERY_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [session.id, hold, isSending, isUnknown, refreshAccount, onClosed])

  /** Mất lượt giữ thì vẫn nhớ các ghế này, để quay lại giữ tiếp cho nhanh. */
  function giveUp(reason: string) {
    saveSelection(session.id, hold.seatIds)
    setEnded(reason)
  }

  async function pay(event: SubmitEvent) {
    event.preventDefault()
    if (isSending) return
    // Không để ai trả đủ tiền chỉ vì quên bấm nút bên cạnh ô mã.
    if (!offer && typedCode.trim()) {
      setProblem('Mã giảm giá chưa được áp dụng. Bấm "Áp dụng", hoặc xoá mã rồi thanh toán.')
      return
    }
    setProblem(null)
    setIsSending(true)
    keyRef.current ??= newPaymentKey()
    // Bỏ khỏi lựa chọn từ trước khi gửi: rời trang giữa chừng mà mua xong thì trang chọn ghế không báo
    // nhầm là có người khác lấy. Chưa mua được thì trang đó vẫn tự chọn lại các ghế đang giữ.
    saveSelection(session.id, [])
    try {
      const { order } = await buy(session.id, hold, keyRef.current, payment, offer)
      keyRef.current = null
      setIsUnknown(false)
      if (hasLeftRef.current) return
      // Gửi lại sau khi mất mạng thì có thể đã mua được từ trước, rồi vé đã bị huỷ.
      if (order.status === 'PAID' || order.status === 'CANCELLED') {
        const isNew = order.status === 'PAID'
        // Bấm quay lại thì về trang chọn ghế, không về trang trả tiền đã xong.
        void navigate(`/orders/${order.id}`, { replace: true, state: { isNew } })
        return
      }
      if (order.status === 'EXPIRED') giveUp('Đã quá thời gian thanh toán')
      else setProblem('Thanh toán bị từ chối. Ghế vẫn đang được giữ, bạn có thể thử lại.')
    } catch (error) {
      if (hasLeftRef.current) return
      const status = error instanceof ApiError ? error.status : null
      if (status === null || status >= 500) {
        setIsUnknown(true)
        setProblem('Chưa biết kết quả. Cứ bấm lại, sẽ không bị tạo thêm đơn thứ hai.')
        return
      }
      // Backend đã từ chối hẳn, không có đơn nào.
      keyRef.current = null
      setIsUnknown(false)
      // RequireAccount tự đưa tới trang đăng nhập rồi quay lại đây.
      if (status === 401) setAccount(null)
      else if (status === 409) giveUp(LOST)
      else if (status === 410) onClosed()
      else if (offer && explainDiscount(error)) {
        setTypedCode('')
        setOffer(null)
        setProblem(
          `${explainDiscount(error)} Bạn chưa bị trừ tiền. Tổng tiền đã tính lại, bấm thanh toán nếu vẫn muốn mua.`,
        )
      } else setProblem('Không thanh toán được. Hãy tải lại trang rồi thử lại.')
    } finally {
      setIsSending(false)
    }
  }

  function explainOtherError(error: unknown) {
    const status = error instanceof ApiError ? error.status : null
    if (status === 401) setAccount(null)
    else if (status === 409 || mustQueue(error)) giveUp(LOST)
    else return 'Chưa kiểm tra được mã. Hãy thử lại.'
    return null
  }

  // Chưa biết kết quả thì chưa vội báo hết giờ: có thể đã trả tiền xong kịp lúc.
  if (ended && !isSending && !isUnknown)
    return <NothingToPay sessionId={session.id} reason={ended} />

  const seats = layout.seats.filter((seat) => hold.seatIds.includes(seat.id))
  return (
    <main className="page checkout">
      <h1>Thanh toán</h1>
      <p className="checkout-clock">
        Ghế được giữ thêm <Countdown endsAt={endsAt} />
      </p>
      <section className="checkout-order" aria-label="Vé sắp mua">
        <div className="order-event" style={{ backgroundColor: artOf(session.title).deep }}>
          <Poster title={session.title} />
          <div>
            <h2>{session.title}</h2>
            <p>{formatWhen(session.startsAt)}</p>
            <p>{session.venueName}</p>
          </div>
        </div>
        <table className="bill">
          <tbody>
            {seats.map((seat) => (
              <tr key={seat.id}>
                <th scope="row">Ghế {seatCode(seat)}</th>
                <td>{formatMoney(prices.get(seat.id)!)}</td>
              </tr>
            ))}
            {offer && (
              <tr>
                <th scope="row">Giảm giá</th>
                <td>−{formatMoney(offer.discount)}</td>
              </tr>
            )}
          </tbody>
        </table>
        <DiscountForm
          sessionId={session.id}
          typed={typedCode}
          onType={setTypedCode}
          offer={offer}
          onChange={(next) => {
            setProblem(null)
            setOffer(next)
          }}
          onOtherError={explainOtherError}
          isLocked={isSending || isUnknown}
        />
      </section>
      <form className="checkout-form" onSubmit={pay}>
        <p className="simulation-note">
          <strong>Đây là thanh toán mô phỏng.</strong> Không có tiền thật nào bị trừ.
        </p>
        <fieldset>
          <legend>Chọn kết quả muốn thử</legend>
          {PAYMENTS.map(({ value, label }) => (
            <label key={value}>
              <input
                type="radio"
                name="payment"
                checked={payment === value}
                onChange={() => setPayment(value)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <p role="alert">{problem}</p>
        <p className="checkout-total" role="status">
          Tổng cộng <strong>{formatMoney(offer?.total ?? hold.total)}</strong>
        </p>
        <button type="submit" className="primary" aria-disabled={isSending}>
          {isSending ? 'Đang xử lý…' : 'Thanh toán mô phỏng'}
        </button>
        <p>
          <BackLink to={`/sessions/${session.id}`}>Quay lại chọn ghế</BackLink>
        </p>
      </form>
    </main>
  )
}

function NothingToPay({ sessionId, reason }: { sessionId: number; reason: string }) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  // Nút vừa bấm đã biến mất, nên đưa người dùng bàn phím và trình đọc màn hình tới đây.
  useEffect(() => headingRef.current?.focus(), [])
  return (
    <main className="notice">
      <h1 ref={headingRef} tabIndex={-1}>
        {reason}
      </h1>
      <p>
        <BackLink to={`/sessions/${sessionId}`} className="button">
          Chọn ghế
        </BackLink>
      </p>
      <p>
        Nếu vừa thanh toán xong thì vé nằm ở <Link to="/account">Vé của tôi</Link>.
      </p>
    </main>
  )
}
