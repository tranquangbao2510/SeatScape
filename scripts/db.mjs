// Bật, tắt riêng database của dự án. Chạy từ thư mục gốc:
//   node scripts/db.mjs start | stop | status
import { fail, isRunning, start, stop } from './postgres.mjs'

const status = () => console.log(isRunning() ? 'Database đang chạy.' : 'Database đang tắt.')

const commands = { start, stop, status }
const command = commands[process.argv[2]]
if (!command) fail('Cách dùng: node scripts/db.mjs start | stop | status')
command()
