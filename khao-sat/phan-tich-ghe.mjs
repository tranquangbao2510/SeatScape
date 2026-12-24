// Phân tích câu trả lời khảo sát ghế theo đúng ke-hoach.md. Đứng ở thư mục gốc:
//   node khao-sat/phan-tich-ghe.mjs khao-sat/du-lieu/ghe.csv
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import {
  bootstrap,
  FAKE_WARNING,
  holm,
  kendall,
  mean,
  number,
  percent,
  pValue,
  readTable,
  resample,
  table,
  tInterval,
} from './thong-ke.mjs'

const TARGET = 40
const book = JSON.parse(readFileSync(new URL('bo-cau-hoi.json', import.meta.url), 'utf8'))

export function report(sheet) {
  const { people, dropped } = clean(sheet)
  const parts = ['# Kết quả khảo sát chấm ghế\n']
  if (sheet.isFake) parts.push(FAKE_WARNING)
  parts.push(
    '## Người trả lời\n',
    `Nhận ${sheet.rows.length} phiếu, dùng ${people.length} phiếu.\n`,
  )
  if (dropped.size > 0) {
    parts.push(table(['Lý do loại', 'Số phiếu'], [...dropped.entries()]) + '\n')
  }
  if (people.length < 2) return [...parts, 'Chưa đủ phiếu để phân tích.\n'].join('\n')
  if (people.length < TARGET) {
    parts.push(`**Chưa đủ ${TARGET} phiếu như kế hoạch, nên mọi kết luận bên dưới chỉ là tạm.**\n`)
  }
  parts.push(...background(sheet, people))

  const results = book.venues.map((venue) => analyse(venue, people))
  const adjusted = holm(results.map(({ formula }) => formula.p))
  results.forEach((result, i) => parts.push(...describe(result, adjusted[i])))
  return parts.join('\n')
}

/** Lọc phiếu theo luật đã chốt. Mỗi phiếu chỉ tính lý do đầu tiên gặp phải. */
export function clean({ headers, rows }) {
  const columns = new Map()
  for (const header of headers) {
    const id = header.match(/^([RNK]\d\d)\./)?.[1]
    if (!id) continue
    if (columns.has(id)) throw new Error(`Câu ${id} có ở hai cột`)
    columns.set(id, header)
  }
  const { attention } = book
  const ids = book.venues.flatMap(({ pairs }) => pairs.map(({ id }) => id))
  const missing = [...ids, attention.id].filter((id) => !columns.has(id))
  if (missing.length > 0) throw new Error(`File thiếu cột cho các câu: ${missing.join(', ')}`)
  const consent = headers.find((header) => /đồng ý/i.test(header.normalize('NFC')))
  if (!consent) throw new Error('File thiếu cột câu hỏi đồng ý tham gia')

  const people = []
  const dropped = new Map()
  for (const row of rows) {
    const choice = (id) => row[columns.get(id)].normalize('NFC').match(/^Ảnh ([AB])$/)?.[1]
    const answers = new Map(ids.map((id) => [id, choice(id)]))
    const reason = !row[consent].normalize('NFC').startsWith('Có')
      ? 'Không đồng ý tham gia hoặc dưới 18 tuổi'
      : [...answers.values()].includes(undefined)
        ? 'Bỏ trống câu so sánh ghế'
        : choice(attention.id) !== attention.expected
          ? 'Sai câu kiểm tra'
          : new Set(answers.values()).size === 1
            ? 'Mọi câu đều chọn cùng một bên'
            : null
    if (reason) dropped.set(reason, (dropped.get(reason) ?? 0) + 1)
    else people.push({ row, answers })
  }
  return { people, dropped }
}

/** Đếm các câu hỏi nền: mọi cột không phải câu so sánh, câu đồng ý hay giờ gửi phiếu. */
function background({ headers }, people) {
  const isBackground = (header) => /^T\d\./.test(header)
  return headers.filter(isBackground).map((header) => {
    const counts = new Map()
    for (const { row } of people) {
      const answer = row[header] || '(bỏ trống)'
      counts.set(answer, (counts.get(answer) ?? 0) + 1)
    }
    const rows = [...counts].sort((a, b) => b[1] - a[1])
    return table([header, 'Số người'], rows) + '\n'
  })
}

/** Mỗi người thành một dòng 0 và 1: ở từng cặp, người đó có chọn ghế mà luật cho là hơn không. */
export function analyse(venue, people) {
  const seats = new Map(venue.seats.map((seat) => [seat.id, seat]))
  const main = venue.pairs.filter(({ kind }) => kind === 'chinh')
  const pairs = main.map(({ id, a, b }) => ({ id, a: seats.get(a), b: seats.get(b) }))
  const rules = {
    formula: (seat) => seat.score,
    distance: (seat) => (venue.nearerIsBetter ? -seat.distance : seat.distance),
    center: (seat) => -Math.abs(seat.offAxisAngle),
  }
  const favourites = Object.fromEntries(
    Object.entries(rules).map(([name, value]) => [
      name,
      pairs.map(({ a, b }) => (value(a) > value(b) ? 'A' : 'B')),
    ]),
  )
  const chosen = people.map(({ answers }) => pairs.map(({ id }) => answers.get(id)))
  const hits = (name) =>
    chosen.map((row) => row.map((side, j) => (side === favourites[name][j] ? 1 : 0)))
  const agreement = hits('formula')
  const perPerson = agreement.map(mean)
  const against = (name) => {
    const other = hits(name).map(mean)
    return { ...tInterval(other), gap: tInterval(perPerson.map((x, i) => x - other[i])) }
  }

  return {
    venue,
    pairs,
    formula: tInterval(perPerson, 0.5),
    bothWays: bootstrap((random) => {
      const columns = resample([...pairs.keys()], random)
      return mean(resample(agreement, random).map((row) => mean(columns.map((j) => row[j]))))
    }),
    distance: against('distance'),
    center: against('center'),
    others: mean(agreementWithOthers(agreement)),
    consistency: mean(consistency(venue, people)),
    shares: pairs.map((_, j) => mean(agreement.map((row) => row[j]))),
    ...ranking(venue, pairs, chosen),
  }
}

/** Mỗi người giống số đông của những người còn lại ở bao nhiêu cặp. Số đông hoà thì tính nửa. */
export function agreementWithOthers(agreement) {
  const totals = agreement[0].map((_, j) => agreement.reduce((sum, row) => sum + row[j], 0))
  const others = agreement.length - 1
  return agreement.map((row) =>
    mean(
      row.map((hit, j) => {
        const share = (totals[j] - hit) / others
        return share === 0.5 ? 0.5 : share > 0.5 === (hit === 1) ? 1 : 0
      }),
    ),
  )
}

/** Hỏi lại đúng cặp đó nhưng đổi chỗ hai ảnh, người trả lời có chọn lại cùng một ghế không. */
export function consistency({ pairs }, people) {
  const repeats = pairs
    .filter(({ kind }) => kind === 'hoi-lai')
    .map(({ id, a, b }) => [pairs.find((pair) => pair.a === b && pair.b === a).id, id])
  return people.map(({ answers }) =>
    mean(repeats.map(([first, again]) => (answers.get(first) !== answers.get(again) ? 1 : 0))),
  )
}

/** Xếp hạng tám ghế từ các lựa chọn, rồi xem thứ tự đó giống thứ tự theo điểm tới đâu. */
function ranking({ seats }, pairs, chosen) {
  const index = new Map(seats.map((seat, i) => [seat.id, i]))
  const strengthsOf = (rows) => {
    const wins = pairs.map(({ a, b }, j) => {
      const forA = rows.filter((row) => row[j] === 'A').length
      return { a: index.get(a.id), b: index.get(b.id), forA, forB: rows.length - forA }
    })
    return bradleyTerry(seats.length, wins)
  }
  const scores = seats.map((seat) => seat.score)
  const strengths = strengthsOf(chosen)
  return {
    strengths,
    tau: kendall(strengths, scores),
    tauRange: bootstrap((random) => kendall(strengthsOf(resample(chosen, random)), scores), 1000),
  }
}

/**
 * Mô hình Bradley-Terry: xác suất ghế i được chọn thay vì ghế j là w[i] / (w[i] + w[j]). Mỗi bên được
 * cộng thêm nửa lượt chọn, nếu không thì ghế chưa ai chọn sẽ có sức hút bằng 0.
 */
export function bradleyTerry(count, wins) {
  const won = Array(count).fill(0)
  for (const { a, b, forA, forB } of wins) {
    won[a] += forA + 0.5
    won[b] += forB + 0.5
  }
  let strengths = Array(count).fill(1)
  for (let round = 0; round < 1000; round++) {
    const shares = Array(count).fill(0)
    for (const { a, b, forA, forB } of wins) {
      const share = (forA + forB + 1) / (strengths[a] + strengths[b])
      shares[a] += share
      shares[b] += share
    }
    const next = won.map((w, i) => w / shares[i])
    const scale = Math.exp(mean(next.map(Math.log)))
    const change = Math.max(...next.map((x, i) => Math.abs(Math.log(x / scale / strengths[i]))))
    strengths = next.map((x) => x / scale)
    if (change < 1e-6) break
  }
  return strengths
}

export function verdict({ low, high }, adjustedP) {
  if (low > 0.5 && adjustedP < 0.05)
    return 'Công thức khớp với lựa chọn của người trả lời hơn đoán mò.'
  if (high < 0.5 && adjustedP < 0.05) return 'Công thức **ngược** với lựa chọn của người trả lời.'
  return 'Chưa kết luận được công thức có hơn đoán mò hay không.'
}

export function compare({ gap }, rule) {
  if (gap.low > 0) return `Công thức khớp hơn luật "${rule}".`
  if (gap.high < 0) return `Luật "${rule}" khớp **hơn** công thức.`
  return `Chưa thấy công thức khớp hơn luật "${rule}".`
}

function describe(result, adjustedP) {
  const { venue, pairs, formula, bothWays, distance, center, shares, strengths } = result
  const range = ({ low, high }) => `${percent(low)} tới ${percent(high)}`
  const distanceRule = venue.nearerIsBetter ? 'ghế gần hơn là hơn' : 'ghế xa hơn là hơn'
  const centerRule = 'ghế giữa hơn là hơn'
  const row = (name, { mean, gap, ...rest }) => [
    name,
    percent(mean),
    range(rest),
    gap ? `${percent(gap.mean)} (${range(gap)})` : '',
  ]
  const order = venue.seats.map((_, i) => i).sort((i, j) => strengths[j] - strengths[i])
  const byScore = venue.seats.map(({ score }) => score).sort((a, b) => b - a)
  const code = (question) => `${question.a.label} và ${question.b.label}`

  return [
    `## ${venue.name}, công thức ${venue.formulaVersion}\n`,
    '**Kết luận theo luật đã chốt**\n',
    `- ${verdict(formula, adjustedP)} Chỉnh Holm: ${pValue(adjustedP)}.`,
    `- ${compare(distance, distanceRule)}`,
    `- ${compare(center, centerRule)}\n`,
    table(
      [
        'Đoán theo',
        'Trúng lựa chọn của người trả lời',
        'Khoảng tin cậy 95%',
        'Công thức hơn bao nhiêu',
      ],
      [
        row('Công thức điểm', formula),
        row(`Luật "${distanceRule}"`, distance),
        row(`Luật "${centerRule}"`, center),
      ],
    ) + '\n',
    `- Lấy mẫu lại cả người lẫn cặp ghế: ${range(bothWays)}.`,
    `- Một người giống số đông những người còn lại: ${percent(result.others)}. Đây là mốc để biết công thức còn cách ý người thật bao xa.`,
    `- Hỏi lại thì chọn đúng ghế cũ: ${percent(result.consistency)}.`,
    `- Thứ tự tám ghế, Kendall tau-b: ${number(result.tau)} (${number(result.tauRange.low)} tới ${number(result.tauRange.high)}).\n`,
    table(
      ['Hạng theo người trả lời', 'Ghế', 'Điểm', 'Hạng theo điểm'],
      order.map((i, rank) => {
        const { label, score } = venue.seats[i]
        return [rank + 1, label, score, byScore.indexOf(score) + 1]
      }),
    ) + '\n',
    table(
      ['Câu', 'Hai ghế', 'Chênh điểm', 'Chọn ghế điểm cao hơn', ''],
      pairs.map((pair, j) => [
        pair.id,
        code(pair),
        Math.abs(pair.a.score - pair.b.score),
        percent(shares[j]),
        shares[j] < 0.5 ? 'Số đông ngược với công thức' : '',
      ]),
    ) + '\n',
  ]
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (!process.argv[2]) {
    console.error('Cách dùng: node khao-sat/phan-tich-ghe.mjs <file csv tải từ Google Forms>')
    process.exit(1)
  }
  console.log(report(readTable(process.argv[2])))
}
