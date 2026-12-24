// Đo hàng chờ lúc mở bán: cùng một đám đông vào một suất, lần không có hàng chờ và lần có. Đứng ở frontend:
//   node perf/queue.mjs --database-thu [--cong 8080] [--nguoi 400] [--cho-vao 50] [--ghi ket-qua]
//
// Chương trình này mua vé thật trong database, nên chỉ chạy với một database riêng, như load.mjs. Cần
// ADMIN_EMAIL và ADMIN_PASSWORD trong .env để bật hàng chờ.
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { gzipSync } from 'node:zlib'
import {
  buyTickets,
  calls,
  checkTickets,
  inTurn,
  percentile,
  Person,
  randomFrom,
  round,
  setPlace,
} from './buyers.mjs'

process.loadEnvFile('../.env')
const { values: options } = parseArgs({
  options: {
    'database-thu': { type: 'boolean', default: false },
    cong: { type: 'string', default: '8080' },
    nguoi: { type: 'string', default: '400' },
    'cho-vao': { type: 'string', default: '50' },
    ghi: { type: 'string' },
  },
})
if (!options['database-thu']) {
  console.error('Sẽ mua vé của nhiều suất. Dùng database riêng rồi thêm --database-thu.')
  process.exit(1)
}

const PEOPLE = Number(options.nguoi)
const MAX_INSIDE = Number(options['cho-vao'])
const ROUNDS = 2
/** Trang chờ hỏi lại sau chừng này. */
const ASK_EVERY_MS = 4000
const POLLING_SECONDS = 8

const broken = []
const expect = (isTrue, message) => isTrue || broken.push(message)
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const admin = new Person(PEOPLE, options.cong)
await admin.call('me', 'GET', '/api/auth/me')
const { ADMIN_EMAIL: username, ADMIN_PASSWORD: password } = process.env
const form = new URLSearchParams({ email: username, password })
if ((await admin.call('dang-nhap', 'POST', '/api/auth/login', form)).status !== 200) {
  throw new Error('Không đăng nhập được tài khoản quản trị')
}
const people = Array.from({ length: PEOPLE }, (_, i) => new Person(i, options.cong))
await inTurn(people, 8, (person) => person.join())

async function setQueue(session, maxInside) {
  const path = `/api/admin/sessions/${session}/queue`
  const { status } = await admin.call('chinh-hang', 'PUT', path, { maxInside })
  if (status !== 204) throw new Error(`Không chỉnh được hàng chờ: ${status}`)
}

const queueUp = (person, session) =>
  person.call('hang-cho', 'POST', `/api/sessions/${session}/queue`)

const isUnexpected = ({ status }) => status === 0 || status >= 500 || status === 429
const p95 = (list) => round(percentile(list, 0.95))

/** Cả đám cùng vào mua một suất. Trả về một dòng của bảng kết quả. */
async function measureOpening(event, session, seed, hasQueue) {
  const first = calls.length
  if (hasQueue) await setQueue(session, MAX_INSIDE)
  let mostInside = 0
  let isOver = false
  const watching = (async () => {
    while (hasQueue && !isOver) {
      const { json } = await admin.call('xem-hang', 'GET', '/api/admin/queues')
      mostInside = Math.max(mostInside, json.find((it) => it.sessionId === session).inside)
      await pause(200)
    }
  })()

  const start = performance.now()
  const results = await Promise.all(
    people.map(async (person, i) => {
      if (hasQueue) {
        // Chưa tới lượt mà giữ ghế thẳng qua API thì phải bị chặn.
        for (;;) {
          const { json } = await queueUp(person, session)
          if (json?.inside) break
          const { status } = await person.hold(session, [1])
          expect(status === 403, `Người ${i} ở ngoài mà giữ ghế nhận ${status}`)
          await pause(ASK_EVERY_MS)
        }
      }
      // Nhân cho xa nhau, không thì seed gần nhau ra số gần nhau và ai cũng mua cùng số vé.
      const random = randomFrom(seed * 7919 + i * 104729)
      const result = await buyTickets(person, event, session, random)
      return result
    }),
  )
  const seconds = (performance.now() - start) / 1000
  isOver = true
  await watching
  if (hasQueue) await setQueue(session, null)

  const check = await checkTickets(people, session, results)
  const name = hasQueue ? `Có, ${MAX_INSIDE} người` : 'Không'
  expect(check.duplicates === 0, `${name}: ${check.duplicates} vé trùng`)
  expect(!results.some(({ failed }) => failed), `${name}: có người gặp lỗi`)
  expect(!hasQueue || mostInside <= MAX_INSIDE, `${name}: có lúc ${mostInside} người ở trong`)

  const list = calls.slice(first).filter(({ person }) => person !== PEOPLE)
  const times = (step, status = 200) =>
    list.filter((call) => call.step === step && call.status === status).map(({ ms }) => ms)
  return [
    name,
    hasQueue ? mostInside : '',
    list.filter(isUnexpected).length,
    round(check.tickets),
    check.duplicates,
    p95(times('so-do')),
    p95(times('giu-ghe')),
    p95(times('thanh-toan')),
    p95(results.map(({ ms }) => ms)),
    hasQueue ? p95(times('hang-cho')) : '',
    hasQueue ? round(times('giu-ghe', 403).length) : '',
    seconds.toFixed(1),
  ]
}

/** Phòng đã đầy, cả đám hỏi tới lượt chưa, hỏi xong là hỏi tiếp ngay, để tìm mức tối đa. */
async function measurePolling(session) {
  setPlace({ scenario: 'hoi-lien-tuc', level: PEOPLE, round: 1 })
  await setQueue(session, 1)
  await queueUp(admin, session)
  const first = calls.length
  const end = performance.now() + POLLING_SECONDS * 1000
  const answers = await Promise.all(
    people.map(async (person) => {
      let hasEntered = false
      while (performance.now() < end) {
        hasEntered ||= (await queueUp(person, session)).json?.inside ?? false
      }
      return hasEntered
    }),
  )
  await setQueue(session, null)
  expect(!answers.includes(true), 'Phòng đầy mà vẫn có người vào được')
  const list = calls.slice(first).filter(({ step }) => step === 'hang-cho')
  const perSecond = list.length / POLLING_SECONDS
  return (
    `${PEOPLE} người hỏi liên tục trong ${POLLING_SECONDS} giây: ${round(perSecond)} lần mỗi giây,` +
    ` p95 ${p95(list.map(({ ms }) => ms))} ms, ${list.filter(isUnexpected).length} lỗi.`
  )
}

const events = (await admin.call('trang-chu', 'GET', '/api/events')).json
const sessions = []
for (const { id } of events.filter(({ type }) => type === 'CONCERT')) {
  const event = (await admin.call('su-kien', 'GET', `/api/events/${id}`)).json
  for (const session of event.sessions) {
    if (session.availableSeats === 2059) sessions.push({ event: id, session: session.id })
  }
}

const rows = []
for (let i = 1; i <= ROUNDS; i++) {
  for (const hasQueue of [false, true]) {
    setPlace({ scenario: hasQueue ? 'co-hang-cho' : 'khong-hang-cho', level: PEOPLE, round: i })
    const { event, session } = sessions.shift()
    rows.push([i, ...(await measureOpening(event, session, i, hasQueue))])
  }
}
const polling = await measurePolling(sessions.shift().session)

const headers = [
  'Lượt',
  'Hàng chờ',
  'Đông nhất ở trong',
  'Lỗi',
  'Vé',
  'Vé trùng',
  'p95 sơ đồ (ms)',
  'p95 giữ ghế (ms)',
  'p95 trả tiền (ms)',
  'p95 từ lúc vào tới có vé (ms)',
  'p95 hỏi tới lượt (ms)',
  'Lần giữ ghế bị chặn',
  'Bán xong cho cả đám (giây)',
]
const line = (cells) => `| ${cells.join(' | ')} |`
const report = [
  `### ${PEOPLE} người cùng vào mua một suất nhà hát 2.059 ghế`,
  '',
  ...[headers, headers.map(() => '---'), ...rows].map(line),
  '',
  polling,
  '',
  broken.length === 0
    ? 'Không có vé trùng, không ai vào quá số người cho phép hay giữ được ghế khi chưa tới lượt.'
    : `HỎNG:\n${broken.map((message) => `- ${message}`).join('\n')}`,
].join('\n')
console.log(report)
if (options.ghi) {
  const header = 'kich_ban,muc,luot,nguoi,buoc,bat_dau_ms,thoi_gian_ms,ma_http'
  const csv = calls.map((call) =>
    [
      ...[call.scenario, call.level, call.round, call.person, call.step],
      ...[call.start.toFixed(1), call.ms.toFixed(1), call.status],
    ].join(','),
  )
  writeFileSync(`${options.ghi}.csv.gz`, gzipSync([header, ...csv].join('\n') + '\n'))
  writeFileSync(`${options.ghi}.md`, report + '\n')
}
process.exit(broken.length === 0 ? 0 : 1)
