// Bật, tắt cả app trên máy bằng một lệnh. Chạy từ thư mục gốc:
//   node scripts/app.mjs start | stop | status | reset
//
// Backend và giao diện chạy ẩn, đóng terminal vẫn còn chạy. Log và số tiến trình nằm trong .run.
import { spawn, spawnSync } from 'node:child_process'
import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { connect } from 'node:net'
import { join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { setTimeout as sleep } from 'node:timers/promises'
import * as database from './postgres.mjs'

const { env, fail, root } = database
const isWindows = process.platform === 'win32'
const runDir = join(root, '.run')
const stateFile = join(runDir, 'state.json')
const jar = join(runDir, 'backend.jar')
const builtJar = join(root, 'backend/target/backend-0.1.0-SNAPSHOT.jar')
const vite = join(root, 'frontend/node_modules/vite/bin/vite.js')
const backendPort = env.BACKEND_PORT || '8080'
const frontendPort = env.FRONTEND_PORT || '5173'
const url = `http://localhost:${frontendPort}`

const services = {
  backend: {
    label: 'backend',
    port: backendPort,
    // Dấu hiệu nhận ra tiến trình của mình trong dòng lệnh của nó.
    mark: jar,
    // Sửa các file này sau khi bật thì phải bật lại.
    inputs: ['backend/src/main', 'backend/pom.xml', '.env'],
    log: join(runDir, 'backend.log'),
    timeoutSeconds: 120,
    command: () => [
      javaPath(),
      ...['-Dstdout.encoding=UTF-8', '-Dstderr.encoding=UTF-8', '-jar', jar],
      // Dòng log này là lúc backend nạp xong dữ liệu mẫu. Cổng mở trước đó vài giây.
      '--logging.level.org.springframework.boot.availability=DEBUG',
    ],
    isReady: () => readFileSync(services.backend.log, 'utf8').includes('ACCEPTING_TRAFFIC'),
  },
  frontend: {
    label: 'giao diện',
    port: frontendPort,
    mark: vite,
    inputs: ['.env'],
    log: join(runDir, 'frontend.log'),
    timeoutSeconds: 60,
    command: () => [process.execPath, vite],
    isReady: () => responds(url),
  },
}

const readState = () => (existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : {})

function updateState(changes) {
  mkdirSync(runDir, { recursive: true })
  writeFileSync(stateFile, JSON.stringify({ ...readState(), ...changes }, null, 2))
}

async function responds(address) {
  try {
    return (await fetch(address, { signal: AbortSignal.timeout(5000) })).ok
  } catch {
    return false
  }
}

function isPortBusy(port) {
  return new Promise((done) => {
    const socket = connect({ host: 'localhost', port: Number(port) })
    socket.once('connect', () => {
      socket.destroy()
      done(true)
    })
    socket.once('error', () => done(false))
  })
}

function isAlive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

function commandLineOf(pid) {
  const result = isWindows
    ? spawnSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          // Không đổi bảng mã thì đường dẫn có dấu tiếng Việt về tới đây bị hỏng.
          '[Console]::OutputEncoding = [Text.Encoding]::UTF8; ' +
            `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`,
        ],
        { encoding: 'utf8', windowsHide: true },
      )
    : spawnSync('ps', ['-ww', '-o', 'command=', '-p', String(pid)], { encoding: 'utf8' })
  if (result.error) fail(`Không xem được tiến trình ${pid}: ${result.error.message}`)
  return result.stdout
}

/**
 * Số tiến trình của phần này nếu do app.mjs bật và còn chạy. Máy khởi động lại thì số cũ có thể đã
 * thuộc về chương trình khác, nên phải đối chiếu cả dòng lệnh.
 */
function ownPid(name) {
  const pid = readState()[name]?.pid
  if (!pid || !isAlive(pid)) return null
  // Windows coi hoa và thường là một, tuỳ lúc mở terminal gõ đường dẫn kiểu nào.
  const plain = (text) => (isWindows ? text.toLowerCase() : text)
  return plain(commandLineOf(pid)).includes(plain(services[name].mark)) ? pid : null
}

/** Lúc sửa gần nhất trong các file và thư mục này, tính cả việc xoá file. */
function lastChange(paths) {
  return Math.max(
    ...paths.map((path) => {
      const full = join(root, path)
      const stat = statSync(full)
      if (!stat.isDirectory()) return stat.mtimeMs
      const children = readdirSync(full, { recursive: true }).map((child) => join(full, child))
      return Math.max(stat.mtimeMs, ...children.map((child) => statSync(child).mtimeMs))
    }),
  )
}

/** Đường dẫn thật của java. Lệnh java trong PATH trên Windows có thể chỉ là chương trình gọi hộ. */
function javaPath() {
  const exe = isWindows ? 'java.exe' : 'java'
  if (env.JAVA_HOME || process.env.JAVA_HOME) {
    const path = join(env.JAVA_HOME || process.env.JAVA_HOME, 'bin', exe)
    if (!existsSync(path)) fail(`Không thấy ${path}. Hãy sửa biến môi trường JAVA_HOME.`)
    return path
  }
  const result = spawnSync(
    exe,
    ['-Dstderr.encoding=UTF-8', '-XshowSettings:properties', '-version'],
    {
      encoding: 'utf8',
      windowsHide: true,
    },
  )
  const home = result.stderr?.match(/^\s*java\.home = (.+?)\s*$/m)?.[1]
  if (!home) fail('Không chạy được java. Hãy cài JDK 21 hoặc 25 rồi mở terminal mới.')
  return join(home, 'bin', exe)
}

function buildBackend() {
  if (
    existsSync(jar) &&
    statSync(jar).mtimeMs > lastChange(['backend/src/main', 'backend/pom.xml'])
  )
    return
  console.log('Code backend mới, đang đóng gói lại. Chờ khoảng một phút...')
  const startedAt = new Date()
  const result = spawnSync(
    `${isWindows ? '.\\mvnw.cmd' : 'sh ./mvnw'} -q package -Dmaven.test.skip=true`,
    {
      cwd: join(root, 'backend'),
      shell: true,
      stdio: 'inherit',
      env: env.JAVA_HOME ? { ...process.env, JAVA_HOME: env.JAVA_HOME } : process.env,
    },
  )
  if (result.status !== 0) {
    fail('Đóng gói backend thất bại, xem lỗi ở trên. Lần đầu đóng gói trên máy thì cần có mạng.')
  }
  // Chạy từ bản chép riêng: trên Windows, jar đang chạy bị khoá nên mvnw verify sẽ không ghi đè được.
  copyFileSync(builtJar, jar)
  // Maven và Windows giữ ngày cũ của file jar, nên tự ghi lại lúc đóng gói.
  utimesSync(jar, startedAt, startedAt)
}

function launch(name) {
  const service = services[name]
  const [program, ...args] = service.command()
  const log = openSync(service.log, 'w')
  const child = spawn(program, args, {
    cwd: join(root, name),
    // Tách khỏi terminal này: Ctrl+C hay đóng cửa sổ không làm app tắt theo.
    detached: true,
    windowsHide: true,
    stdio: ['ignore', log, log],
  })
  child.on('error', (error) => fail(`Không chạy được ${program}: ${error.message}`))
  child.unref()
  closeSync(log)
  updateState({ [name]: { pid: child.pid, startedAt: Date.now() } })
}

/** Phần cuối của log, bỏ các dòng "at ..." của Java để còn thấy được lý do. */
function endOfLog(file) {
  const lines = readFileSync(file, 'utf8').trimEnd().split(/\r?\n/)
  return lines
    .filter((line) => !/^\s+(at |\.\.\. )|^\s*$| (DEBUG|INFO) /.test(line))
    .slice(-20)
    .join('\n')
}

async function waitUntilReady(name) {
  const service = services[name]
  const { pid } = readState()[name]
  const deadline = Date.now() + service.timeoutSeconds * 1000
  while (!(await service.isReady())) {
    const stopped = !isAlive(pid)
    if (stopped || Date.now() > deadline) {
      console.error(endOfLog(service.log))
      fail(
        `\n${stopped ? `Phần ${service.label} tự dừng` : `Chờ mãi phần ${service.label} chưa xong`}, ` +
          `xem log ở trên hoặc trong ${service.log}.\n` +
          'Sửa xong thì chạy lại lệnh start. Muốn tắt các phần đã bật thì chạy lệnh stop.',
      )
    }
    await sleep(500)
  }
}

async function stopService(name) {
  const pid = ownPid(name)
  if (pid) {
    try {
      process.kill(pid)
    } catch (error) {
      // Vừa tự dừng ngay trước đó.
      if (error.code !== 'ESRCH') throw error
    }
    for (let i = 0; isAlive(pid); i++) {
      if (i === 100) fail(`Không tắt được phần ${services[name].label}, tiến trình ${pid}.`)
      await sleep(200)
    }
    console.log(`Đã tắt ${services[name].label}.`)
  }
  updateState({ [name]: undefined })
}

/** Bật database và nhớ lại nếu chính lệnh này đã bật nó. */
function startDatabase() {
  const before = database.runningPid()
  database.powerOn()
  const after = database.runningPid()
  if (after !== before) updateState({ database: after })
  database.start()
}

function stopDatabase() {
  const pid = database.runningPid()
  if (pid && pid === readState().database) database.stop()
  else if (pid) console.log('Database đã chạy sẵn từ trước nên để nguyên.')
  updateState({ database: undefined })
}

async function start() {
  if (!existsSync(vite)) {
    fail(`Chưa cài thư viện giao diện. Đứng ở ${join(root, 'frontend')} chạy: npm.cmd ci`)
  }
  mkdirSync(runDir, { recursive: true })

  const toLaunch = []
  for (const [name, service] of Object.entries(services)) {
    if (ownPid(name)) {
      if (readState()[name].startedAt > lastChange(service.inputs)) continue
      console.log(`Code hoặc .env đã đổi, bật lại ${service.label}.`)
      await stopService(name)
    }
    if (await isPortBusy(service.port)) {
      fail(
        `Cổng ${service.port} của ${service.label} đang có chương trình khác dùng. ` +
          'Nếu đang chạy tay ở cửa sổ khác thì bấm Ctrl+C ở đó rồi chạy lại lệnh này.',
      )
    }
    toLaunch.push(name)
  }

  startDatabase()
  if (toLaunch.includes('backend')) buildBackend()
  if (toLaunch.length > 0) console.log('Đang bật backend và giao diện...')
  toLaunch.forEach(launch)
  for (const name of Object.keys(services)) await waitUntilReady(name)
  if (!(await responds(`${url}/api/health`))) {
    fail(`Giao diện không gọi được backend. Xem log trong ${runDir}`)
  }
  console.log(`\nMở được rồi: ${url}\nTắt: node scripts/app.mjs stop`)
}

async function stop() {
  const names = Object.keys(services)
  const running = names.filter(ownPid)
  if (running.length === 0) console.log('Backend và giao diện đang tắt sẵn.')
  for (const name of names) await stopService(name)
  stopDatabase()
}

function status() {
  for (const [name, { label, port }] of Object.entries(services)) {
    console.log(`${label}: ${ownPid(name) ? `đang chạy, cổng ${port}` : 'app.mjs chưa bật'}`)
  }
  console.log(`database: ${database.isRunning() ? `đang chạy, cổng ${env.DB_PORT}` : 'đang tắt'}`)
}

async function confirmReset(count) {
  console.log(`
Sắp xoá sạch database ${env.DB_NAME} của dự án, không lấy lại được:
  - ${count.users} tài khoản, tính cả tài khoản quản trị
  - ${count.orders} lượt giữ ghế hoặc đơn mua, ${count.tickets} vé
  - sơ đồ sân, sự kiện, suất diễn và giá vé đã tạo hoặc sửa trong trang quản trị
Phòng, sự kiện mẫu, suất diễn mẫu và tài khoản quản trị trong .env được tạo lại khi bật app.
PostgreSQL cài sẵn và database khác trên máy không bị đụng tới.
`)
  const prompt = createInterface({ input: process.stdin, output: process.stdout })
  const closed = new Promise((done) => prompt.once('close', () => done('')))
  const answer = await Promise.race([prompt.question('Gõ XOA rồi Enter để xoá: '), closed])
  prompt.close()
  return answer.trim().toUpperCase() === 'XOA'
}

async function reset() {
  const wasRunning = Boolean(ownPid('backend'))
  if (!wasRunning && (await isPortBusy(backendPort))) {
    fail(
      `Cổng ${backendPort} đang có chương trình khác dùng. ` +
        'Nếu là backend chạy tay thì bấm Ctrl+C ở cửa sổ đó rồi chạy lại lệnh này.',
    )
  }
  const databaseWasOff = !database.isRunning()
  startDatabase()
  const count = database.countData()
  if (!count) {
    console.log('Database chưa có dữ liệu nào để xoá.')
  } else if (await confirmReset(count)) {
    await stopService('backend')
    database.recreate()
    console.log('Đã xoá dữ liệu cũ.')
    if (wasRunning) return start()
    console.log('Bật app lên là có dữ liệu ban đầu: node scripts/app.mjs start')
  } else {
    console.log('\nKhông xoá gì.')
  }
  if (databaseWasOff) stopDatabase()
}

const commands = { start, stop, status, reset }
const command = commands[process.argv[2]]
if (!command) fail('Cách dùng: node scripts/app.mjs start | stop | status | reset')
await command()
