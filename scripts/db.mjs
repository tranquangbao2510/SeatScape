// Bật, tắt database của dự án. Chạy từ thư mục gốc:
//   node scripts/db.mjs start | stop | status
//
// Database là một cụm PostgreSQL riêng trong .pgdata, tách hẳn PostgreSQL cài sẵn trên máy.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseEnv } from 'node:util'

const root = resolve(import.meta.dirname, '..')
const dataDir = join(root, '.pgdata')
const logFile = join(dataDir, 'server.log')

function fail(message) {
  console.error(message)
  process.exit(1)
}

const envFile = join(root, '.env')
if (!existsSync(envFile)) fail('Chưa có file .env. Hãy copy .env.example thành .env trước.')
const env = parseEnv(readFileSync(envFile, 'utf8'))
for (const key of ['DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']) {
  if (!env[key]) fail(`Thiếu ${key} trong file .env.`)
}

/** Chạy một chương trình của PostgreSQL. Dùng PG_BIN nếu có, không thì tìm trong PATH. */
function pg(program, args, options = {}) {
  const exe = process.platform === 'win32' ? `${program}.exe` : program
  const path = env.PG_BIN ? join(env.PG_BIN, exe) : exe
  if (env.PG_BIN && !existsSync(path)) {
    fail(`Không thấy ${path}. Hãy sửa PG_BIN trong .env cho đúng thư mục bin của PostgreSQL 17.`)
  }
  const result = spawnSync(path, args, {
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, ...env, PGPASSWORD: env.DB_PASSWORD },
    ...options,
  })
  if (result.error) fail(`Không chạy được ${program}: ${result.error.message}`)
  return result
}

function must(result, what) {
  if (result.status !== 0) fail(`${what} thất bại.\n${result.stderr ?? ''}`)
  return result
}

const isRunning = () => pg('pg_ctl', ['status', '-D', dataDir]).status === 0

function createCluster() {
  const secretDir = mkdtempSync(join(tmpdir(), 'seatscape-'))
  const passwordFile = join(secretDir, 'pw')
  try {
    writeFileSync(passwordFile, env.DB_PASSWORD, { mode: 0o600 })
    must(
      pg('initdb', [
        ...['-D', dataDir, '-U', 'postgres', '--pwfile', passwordFile],
        ...['-A', 'scram-sha-256', '-E', 'UTF8', '--locale=C'],
      ]),
      'Tạo database',
    )
  } finally {
    rmSync(secretDir, { recursive: true, force: true })
  }
}

function admin(sql) {
  const args = ['-h', '127.0.0.1', '-p', env.DB_PORT, '-U', 'postgres', '-d', 'postgres']
  // psql đọc tên và mật khẩu từ biến môi trường, nên mật khẩu không hiện trên dòng lệnh.
  const vars = ['name', 'user', 'password'].map((v) => `\\getenv ${v} DB_${v.toUpperCase()}\n`)
  return must(
    pg('psql', [...args, '-X', '-v', 'ON_ERROR_STOP=1', '-tA'], { input: vars.join('') + sql }),
    'Chuẩn bị database',
  ).stdout.trim()
}

/** Cổng mà database đang chạy thật sự dùng: dòng 4 trong postmaster.pid. */
const runningPort = () =>
  readFileSync(join(dataDir, 'postmaster.pid'), 'utf8').split('\n')[3].trim()

function start() {
  if (!existsSync(join(dataDir, 'PG_VERSION'))) createCluster()
  // Đã đổi DB_PORT trong .env thì phải bật lại, nếu không sẽ gọi nhầm sang cổng khác.
  if (isRunning() && runningPort() !== env.DB_PORT) stop()
  if (!isRunning()) {
    // stdio ignore để pg_ctl có console ẩn riêng: Ctrl+C ở terminal này không tắt database.
    const options = ['-c', 'listen_addresses=127.0.0.1', '-p', env.DB_PORT].join(' ')
    const started = pg('pg_ctl', ['start', '-w', '-D', dataDir, '-l', logFile, '-o', options], {
      stdio: 'ignore',
    })
    if (started.status !== 0) fail(`Không bật được database. Xem lý do trong ${logFile}`)
  }
  if (!admin("SELECT 1 FROM pg_roles WHERE rolname = :'user';")) {
    admin(`CREATE ROLE :"user" LOGIN PASSWORD :'password';`)
  }
  if (!admin("SELECT 1 FROM pg_database WHERE datname = :'name';")) {
    admin('CREATE DATABASE :"name" OWNER :"user";')
  }
  console.log(`Database đang chạy ở 127.0.0.1:${env.DB_PORT}, tên ${env.DB_NAME}.`)
}

function stop() {
  if (!existsSync(dataDir) || !isRunning()) return console.log('Database đang tắt sẵn.')
  must(pg('pg_ctl', ['stop', '-w', '-m', 'fast', '-D', dataDir]), 'Tắt database')
  console.log('Đã tắt database. Dữ liệu vẫn còn trong .pgdata.')
}

function status() {
  console.log(existsSync(dataDir) && isRunning() ? 'Database đang chạy.' : 'Database đang tắt.')
}

const commands = { start, stop, status }
const command = commands[process.argv[2]]
if (!command) fail('Cách dùng: node scripts/db.mjs start | stop | status')
command()
