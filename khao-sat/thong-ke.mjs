// Đọc CSV và các phép thống kê dùng chung cho hai script phân tích.
import { readFileSync } from 'node:fs'

/** Có cột này thì cả file là dữ liệu giả để thử script. */
export const FAKE_COLUMN = 'DU_LIEU_GIA'
/** Có cột này thì cả file là chạy thử trang đo thời gian, xem frontend/src/study/runs.ts. */
export const TRIAL_COLUMN = 'CHAY_THU'

/** Đọc CSV thành danh sách object. Excel tiếng Việt lưu bằng dấu chấm phẩy, nên nhận cả hai kiểu. */
export function readTable(path) {
  const text = readFileSync(path, 'utf8').replace(/^\uFEFF/, '')
  const firstLine = text.split('\n', 1)[0]
  const delimiter = firstLine.split(';').length > firstLine.split(',').length ? ';' : ','
  const [headers, ...rows] = parseCsv(text, delimiter)
  if (!headers) throw new Error(`${path} không có gì`)
  const names = headers.map((name) => name.trim())
  const repeated = names.find((name, i) => name && names.indexOf(name) !== i)
  if (repeated) throw new Error(`Có hai cột cùng tên: ${repeated}`)
  return {
    headers: names,
    rows: rows.map((row) =>
      Object.fromEntries(names.map((name, i) => [name, (row[i] ?? '').trim()])),
    ),
    isFake: names.includes(FAKE_COLUMN),
    isTrial: names.includes(TRIAL_COLUMN),
  }
}

export function parseCsv(text, delimiter = ',') {
  const rows = []
  let row = []
  let cell = ''
  let isQuoted = false
  const endRow = () => {
    row.push(cell)
    if (row.some((value) => value.trim() !== '')) rows.push(row)
    row = []
    cell = ''
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (isQuoted) {
      if (c !== '"') cell += c
      else if (text[i + 1] === '"') cell += text[++i]
      else isQuoted = false
    } else if (c === '"') isQuoted = true
    else if (c === delimiter) {
      row.push(cell)
      cell = ''
    } else if (c === '\n') endRow()
    else if (c !== '\r') cell += c
  }
  endRow()
  return rows
}

export const mean = (list) => list.reduce((sum, x) => sum + x, 0) / list.length

export function deviation(list) {
  const center = mean(list)
  return Math.sqrt(list.reduce((sum, x) => sum + (x - center) ** 2, 0) / (list.length - 1))
}

/** Trung bình, khoảng tin cậy 95% và p hai phía của kiểm định t so với `expected`. */
export function tInterval(list, expected = 0) {
  const n = list.length
  const center = mean(list)
  if (n < 2) return { n, mean: center, low: NaN, high: NaN, p: NaN }
  const error = deviation(list) / Math.sqrt(n)
  const half = tCritical(n - 1) * error
  const p =
    error === 0 ? (center === expected ? 1 : 0) : tTwoSided((center - expected) / error, n - 1)
  return { n, mean: center, low: center - half, high: center + half, p }
}

/** Xác suất |T| lớn hơn |t|. Đặt t = căn(df) * tan(góc) thì mật độ thành cos^(df - 1), dễ cộng số. */
export function tTwoSided(t, df) {
  const area = (from, to) => {
    const steps = 2000
    const h = (to - from) / steps
    let sum = 0
    for (let i = 0; i <= steps; i++) {
      const weight = i === 0 || i === steps ? 1 : i % 2 ? 4 : 2
      sum += weight * Math.max(0, Math.cos(from + i * h)) ** (df - 1)
    }
    return (sum * h) / 3
  }
  const angle = Math.atan(Math.abs(t) / Math.sqrt(df))
  return area(angle, Math.PI / 2) / area(0, Math.PI / 2)
}

function tCritical(df) {
  let [low, high] = [0, 1000]
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2
    if (tTwoSided(middle, df) > 0.05) low = middle
    else high = middle
  }
  return (low + high) / 2
}

/** Chỉnh p theo Holm khi kiểm định nhiều lần. Trả về đúng thứ tự đầu vào. */
export function holm(values) {
  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b])
  const adjusted = []
  let highest = 0
  order.forEach((index, rank) => {
    highest = Math.max(highest, Math.min(1, values[index] * (values.length - rank)))
    adjusted[index] = highest
  })
  return adjusted
}

/** Kendall tau-b: 1 là cùng thứ tự, 0 là không liên quan, -1 là ngược hẳn. */
export function kendall(xs, ys) {
  let [sum, xPairs, yPairs] = [0, 0, 0]
  for (let i = 0; i < xs.length; i++) {
    for (let j = i + 1; j < xs.length; j++) {
      const x = Math.sign(xs[i] - xs[j])
      const y = Math.sign(ys[i] - ys[j])
      sum += x * y
      xPairs += x * x
      yPairs += y * y
    }
  }
  return sum / Math.sqrt(xPairs * yPairs)
}

/** Khoảng 95% của một con số khi lấy mẫu lại `times` lần. */
export function bootstrap(sample, times = 2000) {
  const random = seeded(1)
  const values = Array.from({ length: times }, () => sample(random)).sort((a, b) => a - b)
  return {
    low: values[Math.floor(times * 0.025)],
    high: values[Math.ceil(times * 0.975) - 1],
  }
}

export const resample = (list, random) => list.map(() => list[Math.floor(random() * list.length)])

/** Bộ sinh số ngẫu nhiên có seed (mulberry32), để chạy lại ra đúng số cũ. */
export function seeded(seed) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle(list, random) {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

const vi = (value, digits) =>
  Number.isFinite(value)
    ? value.toLocaleString('vi-VN', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })
    : 'không tính được'

export const number = (value, digits = 2) => vi(value, digits)
export const percent = (value) => (Number.isFinite(value) ? `${vi(value * 100, 1)}%` : vi(value))
export const pValue = (p) => (p < 0.001 ? 'p < 0,001' : `p = ${vi(p, 3)}`)

/** Vẽ bảng Markdown. */
export function table(headers, rows) {
  const line = (cells) => `| ${cells.join(' | ')} |`
  return [line(headers), line(headers.map(() => '---')), ...rows.map(line)].join('\n')
}

export const FAKE_WARNING =
  '> **DỮ LIỆU GIẢ, CHỈ ĐỂ THỬ SCRIPT.** Mọi con số dưới đây do máy bịa ra. Không trích vào đâu cả.\n'

export const TRIAL_WARNING =
  '> **DỮ LIỆU CHẠY THỬ, KHÔNG PHẢI KẾT QUẢ.** Người làm biết trước đề hoặc chỉ bấm cho biết. Không trích vào đâu cả.\n'
