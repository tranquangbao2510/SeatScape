import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react'
import { useLocation, useNavigate } from 'react-router'
import { useAccount } from '../account/account'
import { ApiError } from '../api'
import type { CameFrom } from '../cameFrom'
import { seatCode } from '../venue/seatSelection'
import type { TakenStatus } from '../venue/takenSeats'
import type { SessionData } from './events'
import { saveHeldSession } from './heldSessions'
import { fetchAvailability, hasEnded, holdSeats, releaseSeats, type Availability } from './holds'
import { mustQueue } from './queue'
import { loadSelection, saveSelection } from './savedSelection'
import { isHoldingSelection, receive, refuse, type SaleState } from './saleState'

const ASK_EVERY_MS = 4000
/** Hỏi hỏng chừng này lần liền thì báo là tình trạng ghế có thể đã cũ. */
const MAX_MISSED_ANSWERS = 2
const LOGGED_OUT = 'Bạn đã đăng xuất. Đăng nhập lại để tiếp tục với các ghế đang giữ.'

type Action =
  | { type: 'select'; seatIds: readonly number[] }
  | { type: 'answer'; availability: Availability; now: number }
  | { type: 'loggedOut'; availability: Availability; now: number }
  | { type: 'held'; availability: Availability; now: number }
  | { type: 'released'; availability: Availability; now: number }
  | { type: 'refused'; error: unknown; wanted: readonly number[] }
  | { type: 'closeNotice' }

/** Chọn, giữ và bỏ giữ ghế của một suất, và luôn biết ghế nào vừa có người lấy. */
export function useSale(
  { session, layout, prices, availability: first }: SessionData,
  firstNotice: string | null,
  /** Suất có hàng chờ và không được ở lại nữa. `isOver` là vì hết lượt. */
  onOut: (isOver: boolean) => void,
) {
  const { account, setAccount, refreshAccount } = useAccount()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  const nameOf = useMemo(() => {
    const names = new Map(layout.seats.map((seat) => [seat.id, seatCode(seat)]))
    return (id: number) => names.get(id) ?? String(id)
  }, [layout])

  const reduce = (state: SaleState, action: Action): SaleState => {
    switch (action.type) {
      case 'select':
        return { ...state, selectedIds: action.seatIds }
      case 'answer':
        return receive(state, action.availability, action.now, nameOf)
      case 'loggedOut':
        // Các ghế đang giữ giờ trông như của người khác, đừng báo là bị người khác lấy.
        return { ...receive(state, action.availability, action.now, nameOf), notice: LOGGED_OUT }
      case 'held': {
        const { availability, now } = action
        const taken = new Set([...availability.held, ...availability.sold])
        // Người dùng có thể đã chọn thêm hay bỏ bớt trong lúc chờ, đừng ghi đè.
        const selectedIds = state.selectedIds.filter((id) => !taken.has(id))
        return { ...receive(state, availability, now, nameOf), selectedIds }
      }
      case 'released':
        return { ...receive(state, action.availability, action.now, nameOf), notice: null }
      case 'refused':
        return refuse(state, action.error, action.wanted, nameOf)
      case 'closeNotice':
        return state.notice === null && state.unanswered === null
          ? state
          : { ...state, notice: null, unanswered: null }
    }
  }
  const [state, dispatch] = useReducer(reduce, null, (): SaleState => {
    const saved = loadSelection(session.id).filter((id) => prices.has(id))
    const blank = { ...first, held: [], sold: [], myHold: null }
    return receive(
      {
        availability: blank,
        selectedIds: saved.slice(0, first.maxSeats),
        holdEndsAt: null,
        visitEndsAt: null,
        opensAt: null,
        notice: firstNotice,
        unanswered: null,
      },
      first,
      performance.now(),
      nameOf,
    )
  })
  const { availability, selectedIds, holdEndsAt, visitEndsAt, opensAt, notice } = state
  const [isSending, setIsSending] = useState(false)
  const [isStale, setIsStale] = useState(false)

  useEffect(() => saveSelection(session.id, selectedIds), [session.id, selectedIds])

  useEffect(() => {
    if (holdEndsAt !== null) saveHeldSession(session, holdEndsAt - performance.now())
  }, [session, holdEndsAt])

  /** Hết lượt mà còn giữ ghế thì backend thôi nói về lượt, nên phải tự nhớ là đã từng có. */
  const hadVisitRef = useRef(false)
  useEffect(() => {
    if (visitEndsAt !== null) hadVisitRef.current = true
  }, [visitEndsAt])
  // Hàng chờ vừa được bật giữa chừng thì chưa từng có lượt nào để mà hết.
  const goOut = (isLoggedOut = false) =>
    onOut(!isLoggedOut && (holdEndsAt !== null || hadVisitRef.current))
  const goOutLater = useEffectEvent(goOut)
  /** Lúc nào thì tình trạng chắc chắn đổi: hết giờ giữ, không giữ thì hết lượt, hoặc tới giờ mở bán. */
  const changesAt = holdEndsAt ?? visitEndsAt ?? opensAt

  useEffect(() => {
    // Đang giữ hay bỏ giữ thì không hỏi: câu trả lời cũ về sau sẽ đè lên kết quả mới.
    if (isSending) return
    const controller = new AbortController()
    let timer: number | undefined
    let isAsking = false
    let missed = 0

    const askLater = () => {
      const untilChange = changesAt === null ? Infinity : changesAt - performance.now()
      // Tới giờ thì hỏi ngay, không chờ tới lượt.
      timer = window.setTimeout(
        ask,
        untilChange > 0 ? Math.min(ASK_EVERY_MS, untilChange) : ASK_EVERY_MS,
      )
    }
    const ask = async () => {
      window.clearTimeout(timer)
      // Tab đang ẩn thì thôi, lúc mở ra lại hỏi ngay.
      if (document.hidden || isAsking) return
      isAsking = true
      try {
        const next = await fetchAvailability(session.id, controller.signal)
        // Tự nhiên không còn giữ ghế nào thì có thể là vừa đăng xuất ở tab khác.
        const isLoggedOut =
          holdEndsAt !== null && next.myHold === null && (await refreshAccount()) === null
        if (controller.signal.aborted) return
        missed = 0
        setIsStale(false)
        dispatch({
          type: isLoggedOut ? 'loggedOut' : 'answer',
          availability: next,
          now: performance.now(),
        })
      } catch (error) {
        if (controller.signal.aborted) return
        if (mustQueue(error)) {
          // Đăng xuất ở tab khác thì cũng bị từ chối y như vậy, mà lượt và ghế thì vẫn còn.
          const account = await refreshAccount().catch(() => undefined)
          if (!controller.signal.aborted) goOutLater(account === null)
          return
        }
        missed += 1
        if (missed >= MAX_MISSED_ANSWERS) setIsStale(true)
      }
      isAsking = false
      askLater()
    }
    askLater()
    document.addEventListener('visibilitychange', ask)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', ask)
    }
  }, [session.id, isSending, holdEndsAt, changesAt, refreshAccount])

  /** Rời trang rồi thì câu trả lời về muộn không được đụng tới trang khác hay tài khoản. */
  const leftRef = useRef<AbortController>(null)
  useEffect(() => {
    const left = new AbortController()
    leftRef.current = left
    return () => left.abort()
  }, [])

  const cameFrom: CameFrom = { from: pathname, isPrevious: true }
  const logIn = () => void navigate('/login', { state: cameFrom })

  async function send(
    request: () => Promise<Availability>,
    type: 'held' | 'released',
    wanted: readonly number[],
  ): Promise<void> {
    const left = leftRef.current?.signal
    if (isSending || !left) return
    dispatch({ type: 'closeNotice' })
    setIsSending(true)
    try {
      dispatch({ type, availability: await request(), now: performance.now() })
    } catch (error) {
      if (left.aborted) return
      if (error instanceof ApiError && error.status === 401) {
        // Hết phiên. Các ghế đang chọn vẫn được nhớ, đăng nhập xong thì quay lại đây.
        setAccount(null)
        logIn()
        return
      }
      if (mustQueue(error)) {
        goOut()
        return
      }
      dispatch({ type: 'refused', error, wanted })
      // Không rõ backend đã làm tới đâu, nên hỏi lại ngay.
      await fetchAvailability(session.id, left).then(
        (next) => dispatch({ type: 'answer', availability: next, now: performance.now() }),
        () => {},
      )
    } finally {
      setIsSending(false)
    }
  }

  const taken: ReadonlyMap<number, TakenStatus> = useMemo(
    () =>
      new Map([
        ...availability.held.map((id) => [id, 'HELD'] as const),
        ...availability.sold.map((id) => [id, 'SOLD'] as const),
      ]),
    [availability],
  )

  return {
    session,
    prices,
    /** Giữ ghế được ngay lúc này. */
    onSale: availability.onSale,
    /** Đã diễn hoặc đã huỷ, không phải là chưa mở bán. */
    hasEnded: hasEnded(availability),
    /** Mở bán lúc nào, theo `performance.now()`. `null` nếu không còn phải chờ. */
    opensAt,
    /** Ban tổ chức đã đổi sơ đồ, giá hoặc giờ diễn sau khi trang này tải xong. */
    isOutdated:
      availability.layoutRevision > layout.revision ||
      availability.sessionRevision > session.revision,
    maxSeats: availability.maxSeats,
    /** Ghế không chọn được, và vì sao. */
    taken,
    selectedIds,
    select: useCallback((seatIds: readonly number[]) => dispatch({ type: 'select', seatIds }), []),
    hold: availability.myHold,
    holdEndsAt,
    visitEndsAt,
    isHoldingSelection: isHoldingSelection(state),
    /** `true` khi chắc chắn chưa đăng nhập. */
    needsLogin: account === null,
    isSending,
    isStale,
    notice,
    closeNotice: () => dispatch({ type: 'closeNotice' }),
    nameOf,
    holdSelection: () =>
      account === null
        ? logIn()
        : void send(() => holdSeats(session.id, selectedIds), 'held', selectedIds),
    pay: () => void navigate(`/sessions/${session.id}/checkout`, { state: cameFrom }),
    release: () => void send(() => releaseSeats(session.id), 'released', []),
  }
}

export type Sale = ReturnType<typeof useSale>
