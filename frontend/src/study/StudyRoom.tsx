import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Venue } from '../venue/Venue'
import type { ViewMode } from '../venue/viewMode'
import type { Seat, VenueLayout } from '../venue/venueLayout'
import { LIMIT, PRACTICE_SECONDS, pricesOf, promptOf, type TaskNumber, type Turn } from './plan'
import { Screen } from './Screen'

/** Người tham gia đã chọn gì, trong bao lâu. */
export type Outcome = { seconds: number; seats: readonly Seat[]; looks: number; leaves: number }

type Props = {
  layout: VenueLayout
  mode: ViewMode
  set: Turn['set']
  /** `null` là bấm thử cho quen, không tính giờ. */
  task: TaskNumber | null
  /** Việc thứ mấy trong bốn việc. */
  taskNumber: number
  isTrial: boolean
  onStop: () => void
  onDone: (outcome: Outcome) => void
}

const HOW_TO = {
  '3d': 'Bấm vào ghế để chọn, bấm lần nữa để bỏ. Kéo để xoay, lăn chuột để phóng to. Chọn một ghế rồi bấm "Xem từ" để ngồi thử ghế đó.',
  '2d': 'Bấm vào ghế để chọn, bấm lần nữa để bỏ. Lăn chuột để phóng to, kéo để dời.',
}

/**
 * Một lần chọn ghế. Phòng dựng sẵn phía sau lời dặn, nên đồng hồ chỉ đếm lúc người tham gia tìm ghế,
 * không đếm lúc máy tải 3D.
 */
export function StudyRoom({ layout, mode, set, task, taskNumber, isTrial, onStop, onDone }: Props) {
  const [selectedIds, setSelectedIds] = useState<readonly number[]>([])
  const [isReady, setIsReady] = useState(mode === '2d')
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const looksRef = useRef(0)
  const leavesRef = useRef(0)
  const prices = useMemo(() => pricesOf(task ?? 1, layout.seats), [task, layout])
  const isRunning = startedAt !== null

  function finish() {
    if (startedAt === null) return
    const elapsed = Math.round((performance.now() - startedAt) / 100) / 10
    onDone({
      // Phiếu nhận từ 0,1 giây.
      seconds: Math.min(LIMIT, Math.max(0.1, elapsed)),
      seats: selectedIds.map((id) => layout.seats.find((seat) => seat.id === id)!),
      looks: looksRef.current,
      leaves: leavesRef.current,
    })
  }
  const finishLate = useEffectEvent(finish)

  useEffect(() => {
    if (!isRunning || task === null) return
    const timer = window.setTimeout(() => finishLate(), LIMIT * 1000)
    const countLeaving = () => {
      if (document.hidden) leavesRef.current += 1
    }
    document.addEventListener('visibilitychange', countLeaving)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', countLeaving)
    }
  }, [isRunning, task])

  function tryToFinish(): string | null {
    if (task === null) {
      const left = PRACTICE_SECONDS - (performance.now() - startedAt!) / 1000
      if (left > 0 && !isTrial) return `Bấm thử thêm ${Math.ceil(left)} giây nữa nhé.`
    } else if (selectedIds.length !== 2) {
      return 'Chọn đúng hai ghế rồi mới bấm nút này.'
    }
    finish()
    return null
  }

  const viewName = mode === '3d' ? 'phòng 3D' : 'sơ đồ 2D'
  return (
    <>
      <div className="study-room" inert={!isRunning}>
        <Venue
          layout={layout}
          selectedIds={selectedIds}
          onSelect={setSelectedIds}
          study={{
            mode,
            prices,
            prompt: task ? promptOf(task, set) : 'Cứ bấm thử cho quen, chưa tính giờ.',
            finishLabel: task ? 'Xong' : 'Tôi quen rồi',
            onFinish: tryToFinish,
            onStop,
            onLook: () => (looksRef.current += 1),
            onReady: () => setIsReady(true),
          }}
        />
      </div>
      {!isRunning && (
        <Screen title={task ? `Việc ${taskNumber} trên 4` : `Làm quen với ${viewName}`}>
          {task ? (
            <>
              <p className="study-prompt">{promptOf(task, set)}</p>
              <p>
                Bấm "Bắt đầu" là máy tính giờ. Đề vẫn hiện ở góc trái. Chọn xong hai ghế thì bấm
                "Xong".
              </p>
            </>
          ) : (
            <>
              <p>{HOW_TO[mode]}</p>
              <p>Bạn có một phút để bấm thử.</p>
            </>
          )}
          <div className="study-actions">
            <button
              type="button"
              className="primary"
              aria-disabled={!isReady}
              onClick={() => {
                if (isReady) setStartedAt(performance.now())
              }}
            >
              {isReady ? (task ? 'Bắt đầu' : 'Bấm thử') : 'Đang dựng phòng…'}
            </button>
            <button type="button" onClick={onStop}>
              Dừng thử
            </button>
          </div>
        </Screen>
      )}
    </>
  )
}
