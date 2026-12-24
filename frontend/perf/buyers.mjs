// Người mua giả, dùng chung cho các chương trình đo trong thư mục này. Gọi thẳng vào backend qua HTTP.
import { randomUUID } from 'node:crypto'
import http from 'node:http'
import { gunzipSync } from 'node:zlib'

const PASSWORD = 'mat-khau-do-tai'
/** Backend chỉ cho mỗi địa chỉ mạng tạo 30 tài khoản, nên chia người mua ra nhiều địa chỉ. */
const PEOPLE_PER_ADDRESS = 25

/** Dữ liệu thô: mỗi yêu cầu một dòng. */
export const calls = []
export let place = { scenario: 'chuan-bi', level: 0, round: 0 }

/** Đang đo kịch bản nào, để ghi vào dữ liệu thô. */
export function setPlace(next) {
  place = next
}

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

/** `port` là cổng của backend. */
export class Person {
  constructor(index, port) {
    this.port = port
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
          port: this.port,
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
export function randomFrom(seed) {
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
export async function buyTickets(person, event, session, random) {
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
export async function checkTickets(people, session, results) {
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

export function percentile(values, share) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.ceil(share * sorted.length) - 1)]
}

export const round = (ms) => Math.round(ms).toLocaleString('vi-VN')

/** Làm lần lượt cho từng người, nhiều nhất `atOnce` người một lúc. */
export async function inTurn(people, atOnce, work) {
  const queue = [...people]
  await Promise.all(
    Array.from({ length: atOnce }, async () => {
      for (let person = queue.shift(); person; person = queue.shift()) await work(person)
    }),
  )
}
