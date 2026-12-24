// Đo lúc nhiều người giữ ghế và mua vé cùng lúc, gọi thẳng vào backend qua HTTP. Đứng ở frontend:
//   node perf/load.mjs --database-thu [--cong 8080] [--ghi ket-qua]
//
// Chương trình này MUA HẾT VÉ của nhiều suất, nên chỉ chạy với một database riêng, xem
// docs/danh-gia-tai.md. Chỉ gọi vào chính máy này. Mỗi lần đo cần một database mới tạo.
//
// Người mua giả đi đúng các bước của trang web nhưng không dừng lại suy nghĩ, nên dồn dập hơn người
// thật nhiều. Vé trùng được đếm từ vé mà từng người nhận về, không hỏi database.
import { writeFileSync } from 'node:fs'
import { arch, cpus, platform, release, totalmem } from 'node:os'
import { monitorEventLoopDelay } from 'node:perf_hooks'
import { parseArgs } from 'node:util'
import { gzipSync } from 'node:zlib'
import {
  buyTickets,
  calls,
  checkTickets,
  inTurn,
  percentile,
  Person,
  place,
  randomFrom,
  round,
  setPlace,
} from './buyers.mjs'

const { values: options } = parseArgs({
  options: {
    'database-thu': { type: 'boolean', default: false },
    cong: { type: 'string', default: '8080' },
    ghi: { type: 'string' },
  },
})
if (!options['database-thu']) {
  console.error('Sẽ mua hết vé của nhiều suất. Dùng database riêng rồi thêm --database-thu.')
  process.exit(1)
}

/** Trang web bỏ cuộc sau chừng này. */
const PAGE_TIMEOUT_MS = 10_000

const ONE_SEAT = { people: 200, rounds: 20 }
const SELL_OUT = { people: 200, rounds: 5 }
const OPENING = { levels: [50, 100, 200, 400], rounds: 3 }
const WATCHING = { levels: [1, 10, 50, 100, 200, 400], seconds: 8 }

function table(title, headers, rows) {
  const line = (cells) => `| ${cells.join(' | ')} |`
  report.push(`### ${title}`, '', line(headers), line(headers.map(() => '---')))
  report.push(...rows.map(line), '')
}

const report = []
/** Những điều không bao giờ được xảy ra. Có một cái là kết quả đo hỏng. */
const broken = []
const expect = (isTrue, message) => isTrue || broken.push(message)

const callsOf = (scenario, level, step) =>
  calls.filter(
    (call) => call.scenario === scenario && call.level === level && (!step || call.step === step),
  )

const unexpected = (list) =>
  list.filter(({ status }) => status === 0 || status >= 500 || status === 429).length

async function measureOneSeat(people, session) {
  const crowd = people.slice(0, ONE_SEAT.people)
  const seats = (await crowd[0].call('so-do', 'GET', `/api/sessions/${session}/layout`)).json.seats
  let winners = 0
  for (let i = 0; i < ONE_SEAT.rounds; i++) {
    setPlace({ scenario: 'mot-ghe', level: ONE_SEAT.people, round: i + 1 })
    const answers = await Promise.all(crowd.map((person) => person.hold(session, [seats[i].id])))
    const won = answers.filter(({ status }) => status === 200).length
    const lost = answers.filter(({ status }) => status === 409).length
    expect(won === 1, `Một ghế, lượt ${i + 1}: ${won} người giữ được`)
    expect(won + lost === crowd.length, `Một ghế, lượt ${i + 1}: có câu trả lời lạ`)
    winners += won
    // Người thắng trả ghế, để lượt sau ai cũng bắt đầu như nhau.
    await crowd[answers.findIndex(({ status }) => status === 200)].call(
      'bo-giu',
      'DELETE',
      `/api/sessions/${session}/holds`,
    )
  }
  const holds = callsOf('mot-ghe', ONE_SEAT.people, 'giu-ghe')
  const times = holds.map(({ ms }) => ms)
  table(
    `${ONE_SEAT.people} người cùng giành một ghế, ${ONE_SEAT.rounds} lượt`,
    ['Yêu cầu', 'Giữ được', 'Nhận 409', 'Lỗi', 'Giữa (ms)', 'p95 (ms)', 'Lâu nhất (ms)'],
    [
      [
        round(holds.length),
        winners,
        round(holds.filter(({ status }) => status === 409).length),
        unexpected(holds),
        round(percentile(times, 0.5)),
        round(percentile(times, 0.95)),
        round(Math.max(...times)),
      ],
    ],
  )
}

/** Cho cả đám cùng vào mua một suất, trả về một dòng số liệu. */
async function measureSale(crowd, event, session, seed) {
  const before = (await crowd[0].watch(session)).json.sold.length
  const start = performance.now()
  const results = await Promise.all(
    crowd.map((person, i) => buyTickets(person, event, session, randomFrom(seed * 1000 + i))),
  )
  const seconds = (performance.now() - start) / 1000
  const check = await checkTickets(crowd, session, results)
  const at = `${place.scenario} ${place.level} lượt ${place.round}`
  expect(check.duplicates === 0, `${at}: ${check.duplicates} vé trùng`)
  expect(check.doubleOrders === 0, `${at}: ${check.doubleOrders} người bị tính hai đơn`)
  expect(check.tickets === check.sold - before, `${at}: số vé khác số ghế đã bán`)
  expect(!results.some(({ failed }) => failed), `${at}: có người gặp lỗi`)
  return { ...check, seconds, results }
}

const total = (list, key) => list.reduce((sum, item) => sum + item[key], 0)

function saleRow(label, level, sales) {
  const list = callsOf(place.scenario, level)
  const holds = list.filter(({ step }) => step === 'giu-ghe')
  const buyers = sales.flatMap(({ results }) => results).filter(({ orders }) => orders.length > 0)
  const journeys = buyers.map(({ ms }) => ms)
  const p = (step) =>
    round(
      percentile(
        callsOf(place.scenario, level, step).map((c) => c.ms),
        0.95,
      ),
    )
  return [
    label,
    round(list.length),
    unexpected(list),
    round(holds.filter(({ status }) => status === 409).length),
    round(total(sales, 'orders')),
    round(total(sales, 'tickets')),
    total(sales, 'duplicates'),
    total(sales, 'doubleOrders'),
    p('so-do'),
    p('giu-ghe'),
    p('thanh-toan'),
    round(percentile(journeys, 0.5)),
    round(percentile(journeys, 0.95)),
    round(list.length / total(sales, 'seconds')),
  ]
}

const SALE_HEADERS = [
  'Người cùng lúc',
  'Yêu cầu',
  'Lỗi',
  'Mất ghế (409)',
  'Đơn',
  'Vé',
  'Vé trùng',
  'Đơn thừa',
  'p95 sơ đồ (ms)',
  'p95 giữ ghế (ms)',
  'p95 trả tiền (ms)',
  'Mua xong, giữa (ms)',
  'Mua xong, p95 (ms)',
  'Yêu cầu mỗi giây',
]

async function measureOpening(people, concert) {
  const rows = []
  let next = 0
  for (const level of OPENING.levels) {
    const sales = []
    for (let i = 1; i <= OPENING.rounds; i++) {
      setPlace({ scenario: 'mo-ban', level, round: i })
      const session = concert.sessions[next++ % concert.sessions.length]
      sales.push(await measureSale(people.slice(0, level), concert.id, session, next))
    }
    rows.push(saleRow(level, level, sales))
  }
  table(`Mở bán nhà hát 2.059 ghế, mỗi mức ${OPENING.rounds} lượt`, SALE_HEADERS, rows)
}

async function measureSellOut(people, movie) {
  const { people: level, rounds } = SELL_OUT
  const sales = []
  for (let i = 1; i <= rounds; i++) {
    setPlace({ scenario: 'chay-ve', level, round: i })
    const sale = await measureSale(people.slice(0, level), movie.id, movie.sessions[i], 100 + i)
    expect(sale.sold === 150, `Cháy vé, lượt ${i}: bán ${sale.sold} trên 150 ghế`)
    sales.push(sale)
  }
  table(`${level} người giành 150 ghế phòng phim tới hết, ${rounds} lượt`, SALE_HEADERS, [
    saleRow(level, level, sales),
  ])
}

/** Người đang mở trang chọn ghế. Ở đây hỏi xong là hỏi tiếp ngay, để tìm mức tối đa. */
async function measureWatching(people, session) {
  const rows = []
  for (const level of WATCHING.levels) {
    setPlace({ scenario: 'xem-ghe', level, round: 1 })
    const start = performance.now()
    const end = start + WATCHING.seconds * 1000
    await Promise.all(
      people.slice(0, level).map(async (person) => {
        while (performance.now() < end) await person.watch(session)
      }),
    )
    const seconds = (performance.now() - start) / 1000
    const list = callsOf('xem-ghe', level)
    const times = list.map(({ ms }) => ms)
    rows.push([
      level,
      round(list.length),
      unexpected(list),
      round(list.length / seconds),
      round(percentile(times, 0.5)),
      round(percentile(times, 0.95)),
      round(percentile(times, 0.99)),
    ])
  }
  table(
    `Hỏi ghế trống liên tục, mỗi mức ${WATCHING.seconds} giây`,
    ['Người cùng lúc', 'Yêu cầu', 'Lỗi', 'Yêu cầu mỗi giây', 'Giữa (ms)', 'p95 (ms)', 'p99 (ms)'],
    rows,
  )
}

const crowdSize = Math.max(ONE_SEAT.people, SELL_OUT.people, ...OPENING.levels, ...WATCHING.levels)
const people = Array.from({ length: crowdSize }, (_, i) => new Person(i, options.cong))
await inTurn(people, 8, (person) => person.join())

/** Suất của từng sự kiện, bỏ suất sắp diễn trong nửa giờ tới để không ngừng bán giữa lúc đo. */
async function findEvents(type) {
  const { json } = await people[0].call('trang-chu', 'GET', '/api/events')
  const events = []
  for (const { id } of json.filter((event) => event.type === type)) {
    const event = (await people[0].call('su-kien', 'GET', `/api/events/${id}`)).json
    const late = Date.now() + 30 * 60_000
    const sessions = event.sessions.filter(({ startsAt }) => Date.parse(startsAt) > late)
    events.push({ id, venue: sessions[0]?.venueName, sessions, size: sessions[0]?.availableSeats })
  }
  return events
}

const movies = await findEvents('MOVIE')
const concerts = (await findEvents('CONCERT')).filter(({ size }) => size === 2059)
const movie = { id: movies[0].id, sessions: movies[0].sessions.map(({ id }) => id) }
const concert = {
  id: concerts[0].id,
  sessions: concerts.flatMap(({ sessions }) => sessions.map(({ id }) => id)),
}

const lag = monitorEventLoopDelay({ resolution: 10 })
lag.enable()
const cpuBefore = process.cpuUsage()
const startedAt = performance.now()

await measureOneSeat(people, movie.sessions[0])
await measureOpening(people, concert)
await measureSellOut(people, movie)
await measureWatching(people, concert.sessions[0])

const cpu = process.cpuUsage(cpuBefore)
const elapsed = performance.now() - startedAt
const slow = calls.filter(({ ms, scenario }) => ms > PAGE_TIMEOUT_MS && scenario !== 'chuan-bi')
report.push(
  `Máy đo: ${cpus()[0].model.trim()}, ${cpus().length} nhân, ${Math.round(totalmem() / 2 ** 30)} GB` +
    ` RAM, ${platform()} ${release()} ${arch()}, Node ${process.version}. Đo lúc ${new Date().toISOString()}.`,
  `Chương trình đo dùng ${((cpu.user + cpu.system) / 1000 / elapsed).toFixed(2)} nhân, bị trễ` +
    ` p99 ${(lag.percentile(99) / 1e6).toFixed(0)} ms.`,
  `Yêu cầu lâu hơn ${PAGE_TIMEOUT_MS / 1000} giây, tức là trang web đã bỏ cuộc: ${slow.length}.`,
  '',
  broken.length === 0
    ? 'Không có vé trùng, đơn thừa hay ghế nào sai.'
    : `HỎNG:\n${broken.map((message) => `- ${message}`).join('\n')}`,
)
console.log(report.join('\n'))

if (options.ghi) {
  const header = 'kich_ban,muc,luot,nguoi,buoc,bat_dau_ms,thoi_gian_ms,ma_http'
  const lines = calls.map((call) =>
    [
      ...[call.scenario, call.level, call.round, call.person, call.step],
      ...[call.start.toFixed(1), call.ms.toFixed(1), call.status],
    ].join(','),
  )
  writeFileSync(`${options.ghi}.csv.gz`, gzipSync([header, ...lines].join('\n') + '\n'))
  writeFileSync(`${options.ghi}.md`, report.join('\n') + '\n')
}
process.exit(broken.length === 0 ? 0 : 1)
