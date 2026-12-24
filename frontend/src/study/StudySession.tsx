import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useBlocker } from 'react-router'
import { seatCode } from '../venue/seatSelection'
import { GROUPS, LIMIT, meetsPrompt, STEPS } from './plan'
import { RatingForm } from './RatingForm'
import { Screen } from './Screen'
import type { Preference, Run, TaskResult } from './runs'
import type { Layouts } from './StudyPage'
import { StudyRoom, type Outcome } from './StudyRoom'

type Props = {
  run: Run
  layouts: Layouts
  onSave: (run: Run) => void
  onLeave: () => void
}

/** Bài của một người tham gia, từ lời xin phép tới lời cảm ơn. */
export function StudySession({ run, layouts, onSave, onLeave }: Props) {
  /** `null` là chưa đồng ý tham gia. */
  const [stepIndex, setStepIndex] = useState<number | null>(null)
  /** Chỉ nằm trong trang cho tới khi làm xong hết. Dừng giữa chừng thì bỏ. */
  const [results, setResults] = useState<readonly TaskResult[]>([])
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [preference, setPreference] = useState<Preference | null>(null)
  const [note, setNote] = useState('')
  const stopRef = useRef<HTMLDialogElement>(null)
  const step = stepIndex === null ? null : STEPS[stepIndex]!
  const isWorking = step !== null && step.kind !== 'thanks'

  useEffect(() => {
    if (!isWorking) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isWorking])
  // Nút lùi của chuột hay bấm nhầm. Trong phòng 3D nó vẫn dùng để đứng dậy, vì không đổi trang.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isWorking && nextLocation.pathname !== currentLocation.pathname,
  )
  useEffect(() => {
    if (blocker.state === 'blocked') blocker.reset()
  }, [blocker])

  const goOn = () => setStepIndex((index) => index! + 1)
  const askToStop = () => stopRef.current?.showModal()

  function agree() {
    // Ghi ngay, để trang có bị đóng giữa chừng thì vẫn đếm được là một lần bỏ dở.
    onSave(run)
    setStepIndex(0)
  }

  function stop() {
    onSave({ ...run, status: 'stopped' })
    onLeave()
  }

  let content: ReactNode
  if (!step) {
    content = (
      <Screen title="Cảm ơn bạn đã giúp!">
        <p>
          Mình đang thử một trang chọn ghế, không phải thử bạn. Bạn sẽ chọn ghế bốn lần, máy tự bấm
          giờ từng lần, mất khoảng 15 phút.
        </p>
        <p>Không ghi tên, không quay hình. Bạn muốn dừng lúc nào cũng được.</p>
        <p>Bạn có từ 18 tuổi trở lên và đồng ý tham gia không?</p>
        <div className="study-actions">
          <button type="button" className="primary" onClick={agree}>
            Có, tôi đồng ý
          </button>
          <button type="button" onClick={onLeave}>
            Không
          </button>
        </div>
      </Screen>
    )
  } else if (step.kind === 'practice' || step.kind === 'task') {
    const { mode, set } = GROUPS[run.group][step.turn]
    const layout = layouts[step.kind === 'task' ? step.task - 1 : 0]!
    content = (
      <StudyRoom
        key={stepIndex}
        layout={layout}
        mode={mode}
        set={set}
        task={step.kind === 'task' ? step.task : null}
        taskNumber={results.length + 1}
        isTrial={run.isTrial}
        onStop={askToStop}
        onDone={(next) => {
          setOutcome(next)
          goOn()
        }}
      />
    )
  } else if (step.kind === 'rating') {
    const { set } = GROUPS[run.group][step.turn]
    const { seats, seconds, ...counts } = outcome!
    const allSeats = layouts[step.task - 1]!.seats
    content = (
      <Screen
        key={stepIndex}
        title={seconds >= LIMIT ? 'Hết giờ rồi, không sao cả' : 'Xong một việc'}
      >
        <RatingForm
          asksConfidence={step.task === 2}
          onStop={askToStop}
          onSubmit={(rating) => {
            const { turn, task } = step
            setResults([
              ...results,
              {
                turn,
                task,
                seconds,
                isPassed: seconds < LIMIT && meetsPrompt(task, set, seats, allSeats),
                seats: seats.map(seatCode).join(', '),
                ...counts,
                ...rating,
              },
            ])
            goOn()
          }}
        />
      </Screen>
    )
  } else if (step.kind === 'preference') {
    const answers: Preference[] = ['3D', '2D', 'như nhau']
    const labels = { '3D': 'Phòng 3D', '2D': 'Sơ đồ 2D', 'như nhau': 'Như nhau' }
    content = (
      <Screen key={stepIndex} title="Câu cuối">
        <p>Nếu tự mua vé, bạn thích dùng cách nào hơn?</p>
        <div className="study-actions">
          {answers.map((answer) => (
            <button
              key={answer}
              type="button"
              onClick={() => {
                setPreference(answer)
                onSave({ ...run, results, preference: answer, status: 'done' })
                goOn()
              }}
            >
              {labels[answer]}
            </button>
          ))}
        </div>
      </Screen>
    )
  } else {
    content = (
      <Screen key={stepIndex} title="Xong rồi, cảm ơn bạn nhiều!">
        <p>Bạn gọi người hướng dẫn giúp nhé.</p>
        <form
          className="study-note"
          onSubmit={(event) => {
            event.preventDefault()
            onSave({ ...run, results, preference, note, status: 'done' })
            onLeave()
          }}
        >
          <label htmlFor="study-note">
            Người hướng dẫn ghi: có chuyện gì bất thường không? Đừng ghi tên.
          </label>
          <textarea
            id="study-note"
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          <button type="submit">Lưu và về trang đầu</button>
        </form>
      </Screen>
    )
  }

  return (
    <>
      {run.isTrial && <p className="study-trial">Chạy thử, không tính vào kết quả</p>}
      {content}
      <dialog ref={stopRef} className="study-stop-dialog" aria-labelledby="study-stop">
        <h2 id="study-stop">Dừng hẳn?</h2>
        <p>Phần bạn đã làm sẽ không được giữ lại.</p>
        <div className="study-actions">
          <button type="button" onClick={stop}>
            Dừng hẳn
          </button>
          <button type="button" className="primary" onClick={() => stopRef.current?.close()}>
            Làm tiếp
          </button>
        </div>
      </dialog>
    </>
  )
}
