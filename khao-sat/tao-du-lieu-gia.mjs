// Bịa câu trả lời để thử hai script phân tích TRƯỚC khi có dữ liệu thật. Đứng ở thư mục gốc:
//   node khao-sat/tao-du-lieu-gia.mjs
//
// File ghi vào thư mục tạm của máy, tên bắt đầu bằng GIA và có cột DU_LIEU_GIA, nên script phân tích
// luôn in cảnh báo. Không chép các file này vào du-lieu/.
import { readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { LIMIT } from './phan-tich-thoi-gian.mjs'
import { FAKE_COLUMN, parseCsv, seeded } from './thong-ke.mjs'

const book = JSON.parse(readFileSync(new URL('bo-cau-hoi.json', import.meta.url), 'utf8'))
const quote = (value) => `"${String(value).replaceAll('"', '""')}"`
const toCsv = (rows) => rows.map((row) => row.map(quote).join(',')).join('\n') + '\n'

export const CONSENT = 'Bạn có đồng ý tham gia không?'
const TITLES = {
  R: 'Xem trọn một bộ phim dài hai tiếng, bạn muốn ngồi chỗ nào hơn?',
  N: 'Xem trọn một đêm nhạc, bạn muốn ngồi chỗ nào hơn?',
  K: 'Câu kiểm tra: hãy làm theo dòng chữ trong ảnh.',
}
export const titleOf = (id) => `${id}. ${TITLES[id[0]]}`

/**
 * Phiếu khảo sát giả. `pull` càng lớn thì người giả càng nghe theo điểm của công thức: 0 là chọn bừa,
 * số âm là chọn ngược.
 */
export function fakeSurvey(count, pull, seed = 1) {
  const random = seeded(seed)
  const pairs = book.venues.flatMap(({ seats, pairs }) => {
    const score = new Map(seats.map((seat) => [seat.id, seat.score]))
    return pairs.map(({ id, a, b }) => ({ id, gap: score.get(a) - score.get(b) }))
  })
  const headers = [
    FAKE_COLUMN,
    'Dấu thời gian',
    CONSENT,
    ...pairs.map(({ id }) => titleOf(id)),
    titleOf(book.attention.id),
    'T1. Bạn đang trả lời bằng thiết bị nào?',
  ]
  const rows = Array.from({ length: count }, () => [
    'GIẢ',
    '',
    'Có, tôi từ 18 tuổi trở lên và đồng ý',
    ...pairs.map(({ gap }) => (random() < 1 / (1 + Math.exp(-pull * gap)) ? 'Ảnh A' : 'Ảnh B')),
    `Ảnh ${book.attention.expected}`,
    random() < 0.7 ? 'Điện thoại' : 'Máy tính',
  ])
  return toCsv([headers, ...rows])
}

/** Phiếu đo thời gian giả, điền vào đúng mẫu phiếu thật. Ở 3D mất gấp `ratio` lần 2D. */
export function fakeTimes(ratio, noise = 0.4, seed = 1) {
  const random = seeded(seed)
  const template = readFileSync(new URL('phieu-do-thoi-gian.csv', import.meta.url), 'utf8')
  const [headers, ...rows] = parseCsv(template.replace(/^\uFEFF/, ''))
  const at = (name) => headers.indexOf(name)
  const filled = rows.map((row) => {
    const copy = [...row]
    const is3D = row[at('cach')] === '3D'
    const typical = row[at('viec')] === '1' ? 25 : 45
    const seconds = typical * (is3D ? ratio : 1) * Math.exp(noise * (random() + random() - 1))
    copy[at('giay')] = Math.min(LIMIT, seconds).toFixed(1)
    copy[at('dat')] = seconds < LIMIT ? 1 : 0
    copy[at('do_de')] = 4 + Math.floor(random() * 4)
    copy[at('tu_tin')] = row[at('viec')] === '2' ? 4 + Math.floor(random() * 4) : ''
    copy[at('thich')] = random() < 0.5 ? '3D' : '2D'
    return ['GIẢ', ...copy]
  })
  return toCsv([[FAKE_COLUMN, ...headers], ...filled])
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  for (const [name, text] of [
    ['GIA-khao-sat-ghe.csv', fakeSurvey(40, 0.08)],
    ['GIA-do-thoi-gian.csv', fakeTimes(1.3)],
  ]) {
    const path = join(tmpdir(), name)
    writeFileSync(path, text)
    console.log(`Đã bịa ${path}`)
  }
}
