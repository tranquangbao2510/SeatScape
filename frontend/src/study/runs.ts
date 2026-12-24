import { ASSIGNED_GROUPS, GROUPS, LIMIT, type Group, type TaskNumber } from './plan'

export type TaskResult = {
  /** Lượt trước là 0, lượt sau là 1. */
  turn: 0 | 1
  task: TaskNumber
  seconds: number
  isPassed: boolean
  /** Ví dụ "F7, F8". */
  seats: string
  /** Đã bấm "Xem từ" hoặc "So sánh" mấy lần. */
  looks: number
  /** Đã chuyển sang cửa sổ hay tab khác mấy lần. */
  leaves: number
  ease: number
  /** Chỉ hỏi ở việc 2. */
  confidence: number | null
}

export type Preference = '3D' | '2D' | 'như nhau'

/** Một người làm bài. Không có tên, email hay giờ giấc. */
export type Run = {
  id: string
  code: string
  group: Group
  /** Chạy thử cho biết trang hoạt động ra sao. Cất riêng, không bao giờ nằm chung với lần đo thật. */
  isTrial: boolean
  /** Ví dụ "1536x864". */
  screen: string
  /** Bản sơ đồ đã dùng. Người sau khác người trước là hai người làm hai phòng khác nhau. */
  layouts: string
  /** Rỗng cho tới khi làm xong cả bài: người bỏ dở thì không giữ lại gì. */
  results: readonly TaskResult[]
  preference: Preference | null
  status: 'started' | 'stopped' | 'done'
  note: string
}

const keyOf = (isTrial: boolean) => (isTrial ? 'seatscape.study.trial' : 'seatscape.study')

/** Đọc không được thì báo lỗi, không coi là chưa có ai, kẻo lần lưu sau ghi đè mất số liệu thật. */
export const loadRuns = (isTrial: boolean) =>
  JSON.parse(localStorage.getItem(keyOf(isTrial)) ?? '[]') as Run[]

/** Lưu thêm hoặc thay lần làm có cùng `id`. */
export function saveRun(run: Run) {
  const runs = loadRuns(run.isTrial)
  const index = runs.findIndex(({ id }) => id === run.id)
  const next = index < 0 ? [...runs, run] : runs.with(index, run)
  localStorage.setItem(keyOf(run.isTrial), JSON.stringify(next))
}

export const deleteTrials = () => localStorage.removeItem(keyOf(true))

export const isDone = (run: Run) => run.status === 'done'

/** Mã và nhóm của người kế tiếp, `null` khi đã đủ người. Ai bỏ dở thì người sau làm lại đúng mã đó. */
export function nextPerson(runs: readonly Run[], isTrial: boolean) {
  if (isTrial) {
    // Lần lượt qua đủ bốn nhóm, để thử được mọi thứ tự.
    return { code: `THU${runs.length + 1}`, group: ((runs.length % 4) + 1) as Group }
  }
  const finished = new Set(runs.filter(isDone).map(({ code }) => code))
  const index = ASSIGNED_GROUPS.findIndex((_, i) => !finished.has(codeAt(i)))
  return index < 0 ? null : { code: codeAt(index), group: ASSIGNED_GROUPS[index]! }
}

const codeAt = (index: number) => `P${String(index + 1).padStart(2, '0')}`

/** Các cột của khao-sat/phieu-do-thoi-gian.csv, rồi tới các cột mà chỉ máy mới ghi được. */
const COLUMNS = [
  'ma_nguoi',
  'nhom',
  'luot',
  'cach',
  'de',
  'viec',
  'giay',
  'dat',
  'do_de',
  'tu_tin',
  'thich',
  'ghe',
  'ghi_chu',
  'ngoi_thu',
  'cua_so',
  'so_do',
] as const

/** Có cột này thì khao-sat/phan-tich-thoi-gian.mjs báo cả file là chạy thử. */
const TRIAL_COLUMN = 'CHAY_THU'

type Line = Partial<Record<(typeof COLUMNS)[number], string | number>>

function linesOf(run: Run, dropouts: Map<string, number>): Line[] {
  const { code, group, screen, layouts, note } = run
  if (!isDone(run)) {
    const nth = (dropouts.get(code) ?? 0) + 1
    dropouts.set(code, nth)
    const why = run.status === 'stopped' ? 'người tham gia dừng' : 'trang bị đóng giữa chừng'
    return [{ ma_nguoi: `${code}-bo-do-${nth}`, nhom: group, ghi_chu: `bỏ dở: ${why}` }]
  }
  return run.results.map((result, i) => {
    const { mode, set } = GROUPS[group][result.turn]
    const notes = [
      result.seconds >= LIMIT && 'hết giờ',
      result.leaves > 0 && `rời cửa sổ ${result.leaves} lần`,
      i === 0 && note.trim(),
    ]
    return {
      ma_nguoi: code,
      nhom: group,
      luot: result.turn + 1,
      cach: mode.toUpperCase(),
      de: set,
      viec: result.task,
      giay: result.seconds.toFixed(1),
      dat: Number(result.isPassed),
      do_de: result.ease,
      tu_tin: result.confidence ?? '',
      thich: i === 0 ? (run.preference ?? '') : '',
      ghe: result.seats,
      ghi_chu: notes.filter(Boolean).join('; '),
      ngoi_thu: result.looks,
      cua_so: screen,
      so_do: layouts,
    }
  })
}

const cell = (value: string | number) => {
  const text = String(value)
  return /[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

/** Dữ liệu thô, đúng định dạng mà script phân tích đọc. */
export function toCsv(runs: readonly Run[], isTrial: boolean): string {
  const dropouts = new Map<string, number>()
  const lines = runs.flatMap((run) => linesOf(run, dropouts))
  const mark = (value: string) => (isTrial ? [value] : [])
  const rows = [
    [...mark(TRIAL_COLUMN), ...COLUMNS],
    ...lines.map((line) => [...mark('x'), ...COLUMNS.map((name) => line[name] ?? '')]),
  ]
  // Ký tự đầu file để Excel đọc đúng tiếng Việt.
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n'
}
