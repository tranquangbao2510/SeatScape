import { useState } from 'react'
import { hasWebGL } from '../venue/hasWebGL'
import { ASSIGNED_GROUPS } from './plan'
import { deleteTrials, isDone, nextPerson, toCsv, type Run } from './runs'
import type { Layouts } from './StudyPage'

type Props = {
  real: readonly Run[]
  trials: readonly Run[]
  layouts: Layouts
  isUnsaved: boolean
  onStart: (run: Run) => void
  onDeleteTrials: () => void
}

/** Ví dụ "cinema-01 bản 1, concert-01 bản 3". */
const versionOf = (layouts: Layouts) =>
  layouts.map(({ code, revision }) => `${code} bản ${revision}`).join(', ')

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  link.click()
  // Thu hồi ngay thì có trình duyệt chưa kịp tải.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Trang của người đứng đo: đang tới ai, bắt đầu, tải số liệu. */
export function StudyHome({ real, trials, layouts, isUnsaved, onStart, onDeleteTrials }: Props) {
  const [canDraw3D] = useState(hasWebGL)
  const [hasMouse] = useState(() => !window.matchMedia('(pointer: coarse)').matches)
  const person = nextPerson(real, false)
  const doneCount = real.filter(isDone).length
  const dropoutCount = real.length - doneCount
  const version = versionOf(layouts)
  const hasOldLayout = real.some((run) => isDone(run) && run.layouts !== version)

  function start(isTrial: boolean) {
    const next = nextPerson(isTrial ? trials : real, isTrial)
    if (!next) return
    onStart({
      ...next,
      id: `${next.code}-${Date.now()}`,
      isTrial,
      screen: `${window.innerWidth}x${window.innerHeight}`,
      layouts: version,
      results: [],
      preference: null,
      status: 'started',
      note: '',
    })
  }

  return (
    <main className="study-screen">
      <h1>Đo thời gian chọn ghế</h1>
      {isUnsaved && (
        <p role="alert" className="study-warning">
          Trình duyệt không lưu được. Tải số liệu về ngay, đóng trang là mất.
        </p>
      )}
      {!canDraw3D ? (
        <p className="study-warning">Trình duyệt này không vẽ được 3D nên không đo được.</p>
      ) : (
        !hasMouse && <p className="study-warning">Hãy đo trên máy tính có chuột.</p>
      )}
      {hasOldLayout && (
        <p className="study-warning">
          Sơ đồ phòng đã đổi so với những người đo trước. Đo tiếp thì hai nhóm người làm hai phòng
          khác nhau, không gộp được.
        </p>
      )}

      <section>
        <h2>Đo thật</h2>
        <p>
          Đã xong {doneCount} trên {ASSIGNED_GROUPS.length} người
          {dropoutCount > 0 && `, ${dropoutCount} lần bỏ dở`}.
          {person ? ` Tiếp theo là ${person.code}.` : ' Đủ người rồi, đừng đo thêm.'}
        </p>
        <div className="study-actions">
          {person && (
            <button
              type="button"
              className="primary"
              disabled={!canDraw3D}
              onClick={() => start(false)}
            >
              Bắt đầu {person.code}
            </button>
          )}
          {real.length > 0 && (
            <button type="button" onClick={() => download('thoi-gian.csv', toCsv(real, false))}>
              Tải số liệu
            </button>
          )}
        </div>
      </section>

      <section>
        <h2>Chạy thử</h2>
        <p>Để xem trang hoạt động ra sao. Cất riêng, không tính vào kết quả.</p>
        <div className="study-actions">
          <button type="button" disabled={!canDraw3D} onClick={() => start(true)}>
            Chạy thử
          </button>
          {trials.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => download('CHAY-THU-thoi-gian.csv', toCsv(trials, true))}
              >
                Tải số liệu chạy thử
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteTrials()
                  onDeleteTrials()
                }}
              >
                Xoá {trials.length} lần chạy thử
              </button>
            </>
          )}
        </div>
      </section>
    </main>
  )
}
