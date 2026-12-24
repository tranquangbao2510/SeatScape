// Chọn ghế và ghép cặp cho khảo sát, ghi ra bo-cau-hoi.json. App phải đang chạy. Đứng ở thư mục gốc:
//   node khao-sat/chon-ghe.mjs
//
// Máy tự chọn theo luật bên dưới, không ai chọn tay. Cùng SEED và cùng sơ đồ ghế thì ra cùng kết quả.
// Đã bắt đầu thu câu trả lời thì KHÔNG chạy lại: câu trả lời cũ sẽ không còn khớp với ảnh.
import { writeFileSync } from 'node:fs'
import { seeded, shuffle } from './thong-ke.mjs'

const SEED = 20261225
const SEATS = 8
/** Mỗi ghế nằm trong bốn cặp, nên mỗi nơi có 8 * 4 / 2 = 16 cặp. */
const PAIRS_PER_SEAT = 4
/** Số cặp hỏi lại lần hai ở mỗi nơi, đổi chỗ hai ảnh, để biết một người có trả lời nhất quán không. */
const REPEATS = 2
/** Hai ghế lệch ít hơn chừng này điểm thì công thức coi như ngang nhau, hỏi cũng không kết luận được. */
const MIN_GAP = 5
/** Số cặp mà công thức nói ngược với từng luật đơn giản, để phân biệt được công thức với luật đó. */
const MIN_AGAINST_RULE = 5

// Không có Sân Bến Gió: sân dùng chung công thức với nhà hát, mà ở đó hai ghế đã khác nhau rõ trong ảnh
// thì ghế gần hơn gần như luôn cao điểm hơn, nên không phân biệt được công thức với luật "cứ gần là hơn".
const VENUES = [
  { code: 'cinema-01', prefix: 'R', nearerIsBetter: false },
  { code: 'concert-01', prefix: 'N', nearerIsBetter: true },
]
const SIZE_WEIGHTS = { distance: 45, horizontalAngle: 35 }
const OTHER_WEIGHTS = {
  CONCERT: { offAxisAngle: 25, elevationAngle: 10 },
  CINEMA: { offAxisAngle: 30, elevationAngle: 15 },
}

const base = process.env.SEATSCAPE_URL ?? 'http://localhost:5173'
const random = seeded(SEED)

const venues = []
for (const venue of VENUES) {
  const response = await fetch(`${base}/api/venues/${venue.code}/layout`)
  if (!response.ok) throw new Error(`Không tải được ${venue.code}: ${response.status}`)
  venues.push(build(venue, await response.json()))
}
const attention = { id: 'K01', kind: 'kiem-tra', venue: 'cinema-01', expected: 'B' }
writeFileSync(
  new URL('bo-cau-hoi.json', import.meta.url),
  JSON.stringify({ seed: SEED, venues, attention }, null, 2) + '\n',
)
for (const { name, seats, pairs, tries } of venues) {
  console.log(`${name}: ${seats.length} ghế, ${pairs.length} câu, thử ${tries} lần`)
}

function build({ code, prefix, nearerIsBetter }, layout) {
  const all = layout.seats.map((seat) => describe(seat, layout.type))
  const lowest = Math.min(...all.map((seat) => seat.score))
  const width = (Math.max(...all.map((seat) => seat.score)) - lowest) / SEATS
  // Chia khoảng điểm của phòng thành tám nấc bằng nhau, mỗi nấc bốc thăm một ghế.
  const steps = Array.from({ length: SEATS }, () => [])
  for (const seat of all) {
    steps[Math.min(SEATS - 1, Math.floor((seat.score - lowest) / width))].push(seat)
  }
  const isNearer = (a, b) => a.distance < b.distance === nearerIsBetter
  const isCentral = (a, b) => Math.abs(a.offAxisAngle) < Math.abs(b.offAxisAngle)

  for (let tries = 1; tries <= 200_000; tries++) {
    const seats = steps.map((step) => step[Math.floor(random() * step.length)])
    const ordered = pairUp(seats, isNearer, isCentral)
    if (!ordered) continue
    return {
      code,
      name: layout.name,
      formulaVersion: layout.formulaVersion,
      nearerIsBetter,
      tries,
      seats,
      pairs: questions(prefix, ordered),
    }
  }
  throw new Error(`${code}: không tìm được bộ ghế thoả điều kiện`)
}

function describe(seat, type) {
  const { view } = seat
  const weights = {
    ...(view.scores.distance === null
      ? { horizontalAngle: SIZE_WEIGHTS.horizontalAngle }
      : { distance: SIZE_WEIGHTS.distance }),
    ...OTHER_WEIGHTS[type],
  }
  const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0)
  const sum = Object.entries(weights).reduce((s, [key, w]) => s + view.scores[key] * w, 0)
  return {
    id: seat.id,
    label: `${seat.section === 'MAIN' ? '' : `${seat.section} `}${seat.row}${seat.number}`,
    score: view.score,
    // Ảnh chụp phòng trống nên không thấy ai che. Đây là điểm khi bỏ phần che khuất ra.
    visibleScore: Math.round((sum / total) * 10) / 10,
    distance: view.distance,
    horizontalAngle: view.horizontalAngle,
    offAxisAngle: view.offAxisAngle,
    elevationAngle: view.elevationAngle,
    cValueMm: view.cValueMm,
  }
}

/**
 * Ghép tám ghế thành các cặp [ghế điểm cao, ghế điểm thấp]: ghế nào cũng có mặt đúng bốn lần, mọi ghế
 * nối được với nhau, và đủ số cặp nói ngược với từng luật đơn giản. `null` nếu thử vài lần không ra.
 */
function pairUp(seats, isNearer, isCentral) {
  const usable = seats
    .flatMap((x, i) => seats.slice(i + 1).map((y) => (x.score > y.score ? [x, y] : [y, x])))
    .filter(
      ([better, worse]) =>
        better.score - worse.score >= MIN_GAP &&
        better.visibleScore - worse.visibleScore >= MIN_GAP,
    )
  const isEnough = (pairs) =>
    pairs.filter(([better, worse]) => !isNearer(better, worse)).length >= MIN_AGAINST_RULE &&
    pairs.filter(([better, worse]) => !isCentral(better, worse)).length >= MIN_AGAINST_RULE
  if (!isEnough(usable)) return null

  for (let attempt = 0; attempt < 50; attempt++) {
    const uses = new Map(seats.map((seat) => [seat, 0]))
    const pairs = shuffle(usable, random).filter((pair) => {
      if (pair.some((seat) => uses.get(seat) === PAIRS_PER_SEAT)) return false
      for (const seat of pair) uses.set(seat, uses.get(seat) + 1)
      return true
    })
    const isFull = pairs.length === (SEATS * PAIRS_PER_SEAT) / 2
    if (isFull && isEnough(pairs) && isConnected(pairs)) return pairs
  }
  return null
}

function isConnected(pairs) {
  const reached = new Set([pairs[0][0]])
  for (let grew = true; grew;) {
    grew = false
    for (const [a, b] of pairs) {
      if (reached.has(a) === reached.has(b)) continue
      reached.add(a).add(b)
      grew = true
    }
  }
  return reached.size === SEATS
}

/** Nửa số câu để ghế điểm cao ở ảnh A, nửa còn lại ở ảnh B. Các câu cuối là cặp hỏi lại, đổi chỗ. */
function questions(prefix, ordered) {
  const sides = shuffle(
    ordered.map((_, i) => i % 2 === 0),
    random,
  )
  const main = shuffle(
    ordered.map(([better, worse], i) => (sides[i] ? [better, worse] : [worse, better])),
    random,
  )
  const list = main.map(([x, y]) => ({ kind: 'chinh', a: x.id, b: y.id }))
  for (const [x, y] of main.slice(0, REPEATS)) list.push({ kind: 'hoi-lai', a: y.id, b: x.id })
  return list.map((question, i) => ({
    id: `${prefix}${String(i + 1).padStart(2, '0')}`,
    ...question,
  }))
}
