import { useState, type SubmitEvent, type WheelEvent } from 'react'
import { Link } from 'react-router'
import { useAccount } from '../account/account'
import { ApiError } from '../api'
import { formatDay, formatMoney } from '../format'
import { LoadFailed } from '../LoadFailed'
import { Loading } from '../Loading'
import { useLoaded } from '../useLoaded'
import { usePageTitle } from '../usePageTitle'
import {
  createDiscount,
  fetchDiscounts,
  setDiscountStopped,
  type DiscountCode,
  type DiscountKind,
} from './discounts'

type Message = { text: string; isError: boolean }

const EMPTY = { code: '', kind: 'PERCENT' as DiscountKind, value: '', lastDay: '', maxUses: '100' }

function explain(error: unknown): string {
  const status = error instanceof ApiError ? error.status : null
  if (status === 409) return 'Đã có mã này rồi. Hãy đặt tên khác.'
  if (status === 400) return 'Có ô điền chưa đúng. Hãy kiểm tra lại.'
  return 'Không gọi được máy chủ. Hãy thử lại.'
}

/** Hôm nay ở Việt Nam, ví dụ "2026-12-25". */
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })

const amountOf = ({ kind, value }: DiscountCode) =>
  kind === 'PERCENT' ? `${value}%` : formatMoney(value)

/** Vì sao mã không dùng được nữa, `null` là vẫn dùng được. */
function endedBy({ isStopped, isExpired, used, maxUses }: DiscountCode): string | null {
  if (isStopped) return 'Đã ngừng'
  if (isExpired) return 'Hết hạn'
  return used >= maxUses ? 'Hết lượt' : null
}

/** Tạo mã giảm giá, xem đã dùng bao nhiêu lượt, ngừng hoặc mở lại. */
export function DiscountsPage() {
  const [loaded, retry] = useLoaded(fetchDiscounts, null)
  const { setAccount } = useAccount()
  /** Danh sách sau lần sửa gần nhất, `null` là chưa sửa gì. */
  const [latest, setLatest] = useState<DiscountCode[] | null>(null)
  const [form, setForm] = useState(EMPTY)
  const [message, setMessage] = useState<Message | null>(null)
  const [isSending, setIsSending] = useState(false)
  usePageTitle('Mã giảm giá')

  if (loaded.kind === 'loading') return <Loading />
  if (loaded.kind === 'failed') {
    return <LoadFailed what="mã giảm giá" error={loaded.error} onRetry={retry} />
  }
  const discounts = latest ?? loaded.value
  const isPercent = form.kind === 'PERCENT'

  /** Trả về `true` nếu đã xong. */
  async function change(send: () => Promise<DiscountCode[]>, done: string) {
    if (isSending) return false
    setMessage(null)
    setIsSending(true)
    try {
      setLatest(await send())
      setMessage({ text: done, isError: false })
      return true
    } catch (error) {
      setMessage({ text: explain(error), isError: true })
      if (error instanceof ApiError && error.status === 401) setAccount(null)
      return false
    } finally {
      setIsSending(false)
    }
  }

  async function create(event: SubmitEvent) {
    event.preventDefault()
    const code = form.code.trim().toUpperCase()
    const discount = { ...form, code, value: Number(form.value), maxUses: Number(form.maxUses) }
    if (await change(() => createDiscount(discount), `Đã tạo mã ${code}.`)) setForm(EMPTY)
  }

  const toggle = ({ id, code, isStopped }: DiscountCode) =>
    change(
      () => setDiscountStopped(id, !isStopped),
      isStopped ? `Đã mở lại mã ${code}.` : `Đã ngừng mã ${code}.`,
    )

  const field = (name: keyof typeof EMPTY, label: string, attributes: object) => (
    <div className="zone-field">
      <label htmlFor={`discount-${name}`}>{label}</label>
      <input
        id={`discount-${name}`}
        autoComplete="off"
        required
        value={form[name]}
        onChange={(event) => setForm({ ...form, [name]: event.target.value })}
        {...attributes}
      />
    </div>
  )
  const number = {
    type: 'number',
    min: 1,
    // Lăn chuột để cuộn trang mà con trỏ còn trong ô thì trình duyệt đổi luôn số trong ô.
    onWheel: (event: WheelEvent<HTMLInputElement>) => event.currentTarget.blur(),
  }

  return (
    <main className="page">
      <p>
        <Link to="/admin">Quản trị</Link>
      </p>
      <h1>Mã giảm giá</h1>
      <p>Mỗi người dùng mỗi mã một lần. Đơn trả tiền xong mới tính là một lượt.</p>
      <form className="discount-new" onSubmit={create}>
        {field('code', 'Mã, 3 đến 20 chữ không dấu hoặc số', {
          pattern: '\\s*[A-Za-z0-9]{3,20}\\s*',
          title: 'Từ 3 đến 20 chữ không dấu hoặc số, viết liền',
          autoCapitalize: 'characters',
          spellCheck: false,
        })}
        <div className="zone-field">
          <label htmlFor="discount-kind">Giảm theo</label>
          <select
            id="discount-kind"
            value={form.kind}
            onChange={(event) =>
              setForm({ ...form, kind: event.target.value as DiscountKind, value: '' })
            }
          >
            <option value="PERCENT">Phần trăm</option>
            <option value="AMOUNT">Số tiền</option>
          </select>
        </div>
        {field('value', isPercent ? 'Giảm bao nhiêu phần trăm' : 'Giảm bao nhiêu đồng', {
          ...number,
          max: isPercent ? 100 : 100_000_000,
        })}
        {field('lastDay', 'Dùng tới hết ngày', { type: 'date', min: today() })}
        {field('maxUses', 'Số lượt', { ...number, max: 1_000_000 })}
        <button type="submit" className="primary" aria-disabled={isSending}>
          Tạo mã
        </button>
      </form>
      {message && <p role={message.isError ? 'alert' : 'status'}>{message.text}</p>}

      <h2 id="discounts">Các mã đã tạo</h2>
      {discounts.length === 0 ? (
        <p>Chưa có mã nào.</p>
      ) : (
        <div className="table-scroller" role="region" aria-labelledby="discounts" tabIndex={0}>
          <table className="discount-table">
            <thead>
              <tr>
                <th scope="col">Mã</th>
                <th scope="col">Giảm</th>
                <th scope="col">Đã dùng</th>
                <th scope="col">Dùng tới hết ngày</th>
                <th scope="col">
                  <span className="visually-hidden">Ngừng hoặc mở lại</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {discounts.map((discount) => {
                const ended = endedBy(discount)
                return (
                  <tr key={discount.id}>
                    <th scope="row">
                      {discount.code}
                      {ended && <small className="is-unusual">{ended}</small>}
                    </th>
                    <td>{amountOf(discount)}</td>
                    <td>
                      {discount.used.toLocaleString('vi-VN')} trên{' '}
                      {discount.maxUses.toLocaleString('vi-VN')} lượt
                    </td>
                    <td>{formatDay(`${discount.lastDay}T00:00:00+07:00`)}</td>
                    <td>
                      <button
                        type="button"
                        aria-label={`${discount.isStopped ? 'Mở lại' : 'Ngừng'} mã ${discount.code}`}
                        aria-disabled={isSending}
                        onClick={() => void toggle(discount)}
                      >
                        {discount.isStopped ? 'Mở lại' : 'Ngừng'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </main>
  )
}
