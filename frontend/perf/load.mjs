// Đo lúc nhiều người giữ ghế và mua vé cùng lúc, gọi thẳng vào backend qua HTTP. Đứng ở frontend:
//   node perf/load.mjs --database-thu [--cong 8080] [--ghi ket-qua]
//
// Chương trình này MUA HẾT VÉ của nhiều suất, nên chỉ chạy với một database riêng, xem
// docs/danh-gia-tai.md. Chỉ gọi vào chính máy này. Mỗi lần đo cần một database mới tạo.
//
// Người mua giả đi đúng các bước của trang web nhưng không dừng lại suy nghĩ, nên dồn dập hơn người
// thật nhiều. Vé trùng được đếm từ vé mà từng người nhận về, không hỏi database.
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import http from 'node:http'
import { arch, cpus, platform, release, totalmem } from 'node:os'
import { monitorEventLoopDelay } from 'node:perf_hooks'
import { parseArgs } from 'node:util'
import { gunzipSync, gzipSync } from 'node:zlib'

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

const PASSWORD = 'mat-khau-do-tai'
/** Backend chỉ cho mỗi địa chỉ mạng tạo 30 tài khoản, nên chia người mua ra nhiều địa chỉ. */
const PEOPLE_PER_ADDRESS = 25
/** Trang web bỏ cuộc sau chừng này. */
const PAGE_TIMEOUT_MS = 10_000

const ONE_SEAT = { people: 200, rounds: 20 }
const SELL_OUT = { people: 200, rounds: 5 }
const OPENING = { levels: [50, 100, 200, 400], rounds: 3 }
const WATCHING = { levels: [1, 10, 50, 100, 200, 400], seconds: 8 }

/** Dữ liệu thô: mỗi yêu cầu một dòng. */
const calls = []
let place = { scenario: 'chuan-bi', level: 0, round: 0 }

/**
 * Sơ đồ ai cũng nhận y như nhau, nên chỉ giải nén và đọc một lần. Không thì chương trình đo bận đọc
 * 400 bản sơ đồ, và thời gian chờ đo được là của chính nó.
 */
let latestLayout = { content: Buffer.alloc(0), json: null }

function parse(content, isCompressed) {
  if (content.equals(latestLayout.content)) return latestLayout.json
  const text = (isCompressed ? gunzipSync(content) : content).toString()
  const json = text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : null
  if (json?.tiers) latestLayout = { content, json }
  return json
}

class Person {
  constructor(index) {
    this.index = index
    this.email = `tai-${index}-${randomUUID()}@example.com`
    // Cả dải 127.x.x.x đều là máy này.
    this.address = `127.0.2.${1 + Math.floor(index / PEOPLE_PER_ADDRESS)}`
    this.cookies = new Map()
    this.agent = new http.Agent({ keepAlive: true })
  }

  /** Gửi một yêu cầu và ghi lại thời gian, tính tới lúc nhận xong câu trả lời. */
  call(step, method, path, body) {
    const start = performance.now()
    const { scenario, level, round } = place
    return new Promise((resolve) => {
      const done = (status, content = Buffer.alloc(0), isCompressed = false) => {
        const ms = performance.now() - start
        calls.push({ scenario, level, round, person: this.index, step, start, ms, status })
        resolve({ status, json: parse(content, isCompressed) })
      }
      const isForm = body instanceof URLSearchParams
      const content = body && (isForm ? body.toString() : JSON.stringify(body))
      const request = http.request(
        {
          host: '127.0.0.1',
          port: options.cong,
          localAddress: this.address,
          agent: this.agent,
          method,
          path,
          headers: {
            'Accept-Encoding': 'gzip',
            Cookie: [...this.cookies].map((pair) => pair.join('=')).join('; '),
            ...(method !== 'GET' && { 'X-XSRF-TOKEN': this.cookies.get('XSRF-TOKEN') ?? '' }),
            ...(content && {
              'Content-Type': isForm ? 'application/x-www-form-urlencoded' : 'application/json',
              'Content-Length': Buffer.byteLength(content),
            }),
          },
        },
        (response) => {
          for (const line of response.headers['set-cookie'] ?? []) {
            const [name, value] = line.split(';')[0].split('=')
            if (value) this.cookies.set(name, value)
            else this.cookies.delete(name)
          }
          const parts = []
          response.on('data', (part) => parts.push(part))
          response.on('end', () => {
            const isCompressed = response.headers['content-encoding'] === 'gzip'
            done(response.statusCode, Buffer.concat(parts), isCompressed)
          })
          response.on('error', () => done(0))
        },
      )
      // Mã 0 trong dữ liệu thô: không nhận được câu trả lời.
      request.on('error', () => done(0))
      request.end(content)
    })
  }

  async join() {
    await this.call('me', 'GET', '/api/auth/me')
    const account = { email: this.email, password: PASSWORD }
    const created = await this.call('dang-ky', 'POST', '/api/auth/register', account)
    if (created.status !== 201) throw new Error(`Không tạo được tài khoản: ${created.status}`)
    const form = new URLSearchParams(account)
    const loggedIn = await this.call('dang-nhap', 'POST', '/api/auth/login', form)
    if (loggedIn.status !== 200) throw new Error(`Không đăng nhập được: ${loggedIn.status}`)
  }

  hold(session, seatIds) {
    return this.call('giu-ghe', 'POST', `/api/sessions/${session}/holds`, { seatIds })
  }

  watch(session) {
    return this.call('ghe-trong', 'GET', `/api/sessions/${session}/availability`)
  }

  /** Bấm "Thanh toán" hai lần liền: hai yêu cầu giống hệt nhau cùng lúc. */
  async payTwice(session, hold) {
    const purchase = {
      sessionId: session,
      seatIds: hold.seatIds,
      total: hold.total,
      idempotencyKey: randomUUID(),
      simulatedPayment: 'SUCCESS',
    }
    const answers = await Promise.all(
      [1, 2].map(() => this.call('thanh-toan', 'POST', '/api/orders', purchase)),
    )
    return answers.filter((answer) => answer.status === 200).map((answer) => answer.json)
  }
}

/** Số ngẫu nhiên có seed, để lần nào cũng chọn ghế theo cùng một dãy số. */
function randomFrom(seed) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 2 ** 32
  }
}

/** Chọn các ghế đứng liền trong danh sách ghế còn trống. Ai cũng thích ghế điểm cao nên hay đụng nhau. */
function choose(seats, taken, count, random) {
  const free = seats.filter((seat) => !taken.has(seat.id))
  if (free.length === 0) return []
  const best = Array.from({ length: 3 }, () => Math.floor(random() * free.length)).sort(
    (a, b) => free[b].score - free[a].score,
  )[0]
  const start = Math.max(0, Math.min(best, free.length - count))
  return free.slice(start, start + count).map((seat) => seat.id)
}

const takenIn = (availability) => new Set([...availability.held, ...availability.sold])

/**
 * Đi từ trang sự kiện tới lúc cầm vé. Mất ghế thì chọn ghế khác, tới khi mua được hoặc không còn ghế
 * nào trống.
 */
async function buyTickets(person, event, session, random) {
  const start = performance.now()
  await person.call('su-kien', 'GET', `/api/events/${event}`)
  const [layout, , first] = await Promise.all([
    person.call('so-do', 'GET', `/api/sessions/${session}/layout`),
    person.call('gia-ve', 'GET', `/api/sessions/${session}/prices`),
    person.watch(session),
  ])
  if (layout.status !== 200 || first.status !== 200) return { failed: true, orders: [] }
  const seats = layout.json.seats
  const wanted = 1 + Math.floor(random() * 4)
  let taken = takenIn(first.json)
  for (let attempts = 1; ; attempts++) {
    const seatIds = choose(seats, taken, wanted, random)
    if (seatIds.length === 0) return { attempts, ms: performance.now() - start, orders: [] }
    const answer = await person.hold(session, seatIds)
    if (answer.status === 200) {
      const orders = await person.payTwice(session, answer.json.myHold)
      return { attempts, ms: performance.now() - start, orders, failed: orders.length < 2 }
    }
    if (answer.status !== 409) return { failed: true, orders: [] }
    const latest = await person.watch(session)
    if (latest.status !== 200) return { failed: true, orders: [] }
    taken = takenIn(latest.json)
  }
}

/** Đếm vé trùng trong mọi vé mà mọi người nhận về, và so với số ghế backend nói là đã bán. */
async function checkTickets(people, session, results) {
  const ownerOfSeat = new Map()
  const orderIds = new Set()
  let tickets = 0
  let duplicates = 0
  let doubleOrders = 0
  for (const { orders } of results) {
    const ids = new Set(orders.map(({ order }) => order.id))
    doubleOrders += Math.max(0, ids.size - 1)
    for (const id of ids) {
      orderIds.add(id)
      for (const { seat } of orders.find(({ order }) => order.id === id).tickets) {
        const name = `${seat.section} ${seat.row}${seat.number}`
        if (ownerOfSeat.has(name)) duplicates++
        ownerOfSeat.set(name, id)
        tickets++
      }
    }
  }
  const { json } = await people[0].watch(session)
  return { orders: orderIds.size, tickets, duplicates, doubleOrders, sold: json.sold.length }
}

function percentile(values, share) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.ceil(share * sorted.length) - 1)]
}

const round = (ms) => Math.round(ms).toLocaleString('vi-VN')

function table(title, headers, rows) {
  const line = (cells) => `| ${cells.join(' | ')} |`
  report.push(`### ${title}`, '', line(headers), line(headers.map(() => '---')))
  report.push(...rows.map(line), '')
}

const report = []
/** Những điều không bao giờ được xảy ra. Có một cái là kết quả đo hỏng. */
const broken = []
const expect = (isTrue, message) => isTrue || broken.push(message)

async function inTurn(people, atOnce, work) {
  const queue = [...people]
  await Promise.all(
    Array.from({ length: atOnce }, async () => {
      for (let person = queue.shift(); person; person = queue.shift()) await work(person)
    }),
  )
}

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
    place = { scenario: 'mot-ghe', level: ONE_SEAT.people, round: i + 1 }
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
      place = { scenario: 'mo-ban', level, round: i }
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
    place = { scenario: 'chay-ve', level, round: i }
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
    place = { scenario: 'xem-ghe', level, round: 1 }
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
const people = Array.from({ length: crowdSize }, (_, i) => new Person(i))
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
