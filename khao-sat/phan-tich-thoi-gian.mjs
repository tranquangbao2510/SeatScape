// Phân tích phiếu đo thời gian chọn ghế ở 3D so với 2D theo đúng ke-hoach.md. Đứng ở thư mục gốc:
//   node khao-sat/phan-tich-thoi-gian.mjs khao-sat/du-lieu/thoi-gian.csv
import { pathToFileURL } from 'node:url'
import {
  FAKE_WARNING,
  mean,
  number,
  pValue,
  readTable,
  table,
  tInterval,
  TRIAL_WARNING,
} from './thong-ke.mjs'

const TARGET = 24
/** Quá chừng này giây thì dừng, ghi đúng số này và ghi là không đạt. */
export const LIMIT = 180
/** Mỗi nhóm làm lượt trước rồi lượt sau, mỗi lượt gồm cách xem và bộ đề. */
export const GROUPS = {
  1: ['3D-A', '2D-B'],
  2: ['2D-A', '3D-B'],
  3: ['3D-B', '2D-A'],
  4: ['2D-B', '3D-A'],
}

/** Gom phiếu theo người. Thiếu dòng hay sai nhóm thì dừng, vì đó là lỗi nhập liệu phải sửa tay. */
export function readPeople({ headers, rows, isTrial }) {
  const needed = [
    'ma_nguoi',
    'nhom',
    'luot',
    'cach',
    'de',
    'viec',
    'giay',
    'dat',
    'do_de',
    'tu_tin',
  ]
  const missing = needed.filter((name) => !headers.includes(name))
  if (missing.length > 0) throw new Error(`Phiếu thiếu cột: ${missing.join(', ')}`)

  // Trang đo cất hai loại riêng nhau, nên lẫn vào là do chép tay.
  const stray = rows.find(({ ma_nguoi }) => ma_nguoi.startsWith('THU') !== Boolean(isTrial))
  if (stray)
    throw new Error(`Người ${stray.ma_nguoi}: chạy thử và đo thật bị để lẫn trong một file`)

  const byPerson = Map.groupBy(rows, (row) => row.ma_nguoi)
  const people = []
  for (const [id, lines] of byPerson) {
    // Phiếu in sẵn đủ người, ai chưa làm thì mọi ô giây còn trống.
    if (lines.every((line) => line.giay === '')) continue
    const fail = (why) => {
      throw new Error(`Người ${id}: ${why}`)
    }
    if (lines.length !== 4) fail(`cần đúng 4 dòng, đang có ${lines.length}`)
    const tasks = lines.map((line) => {
      const amount = (name, low, high) => {
        const value = line[name] === '' ? NaN : Number(line[name].replace(',', '.'))
        if (!(value >= low && value <= high)) fail(`cột ${name} phải từ ${low} tới ${high}`)
        return value
      }
      const turn = amount('luot', 1, 2)
      const task = amount('viec', 1, 2)
      if (GROUPS[line.nhom]?.[turn - 1] !== `${line.cach}-${line.de}`) {
        fail(`lượt ${turn} không đúng với nhóm ${line.nhom}`)
      }
      const passed = amount('dat', 0, 1)
      const seconds = amount('giay', 0.1, LIMIT)
      if (seconds === LIMIT && passed) fail(`hết ${LIMIT} giây thì phải ghi dat là 0`)
      return {
        turn,
        view: line.cach,
        task,
        seconds,
        passed,
        ease: amount('do_de', 1, 7),
        confidence: task === 2 ? amount('tu_tin', 1, 7) : null,
        // Phiếu ghi tay không có cột này.
        looks: line.ngoi_thu ? amount('ngoi_thu', 0, 1000) : null,
      }
    })
    if (new Set(tasks.map(({ view, task }) => `${view}${task}`)).size !== 4)
      fail('có việc bị ghi hai lần')
    people.push({
      id,
      group: lines[0].nhom,
      preference: lines.map((l) => l.thich).find(Boolean),
      tasks,
    })
  }
  return people
}

/** Số lần có người bỏ dở: cả bài không có số giây nào, và có ghi lý do. */
export function countDropouts({ rows }) {
  const people = Map.groupBy(rows, (row) => row.ma_nguoi)
  return [...people.values()].filter(
    (lines) => lines.every((line) => !line.giay) && lines.some((line) => line.ghi_chu),
  ).length
}

/** Tỉ số thời gian giữa hai nhóm việc của cùng một người, tính trên logarit rồi đổi ngược lại. */
export function timeRatio(people, isTop, isBottom) {
  const logs = (tasks, pick) => mean(tasks.filter(pick).map(({ seconds }) => Math.log(seconds)))
  const gaps = people.map(({ tasks }) => logs(tasks, isTop) - logs(tasks, isBottom))
  const { n, mean: center, low, high, p } = tInterval(gaps)
  return {
    n,
    ratio: Math.exp(center),
    low: Math.exp(low),
    high: Math.exp(high),
    p,
  }
}

const is3D = ({ view }) => view === '3D'
const is2D = ({ view }) => view === '2D'

export function verdict({ ratio, low, high, p }) {
  if (p >= 0.05 || !(low > 1 || high < 1)) return 'Chưa kết luận được cách nào nhanh hơn.'
  return ratio > 1
    ? `Chọn ghế ở 3D **lâu hơn** 2D ${number((ratio - 1) * 100, 0)}%.`
    : `Chọn ghế ở 3D **nhanh hơn** 2D ${number((1 - ratio) * 100, 0)}%.`
}

export function report(sheet) {
  const people = readPeople(sheet)
  const parts = ['# Thời gian chọn ghế ở 3D so với 2D\n']
  if (sheet.isFake) parts.push(FAKE_WARNING)
  if (sheet.isTrial) parts.push(TRIAL_WARNING)
  parts.push(`${people.length} người đã làm, ${countDropouts(sheet)} lần bỏ dở.\n`)
  if (people.length < 2) return [...parts, 'Chưa đủ người để phân tích.\n'].join('\n')
  if (people.length < TARGET) {
    parts.push(`**Chưa đủ ${TARGET} người như kế hoạch, nên mọi kết luận bên dưới chỉ là tạm.**\n`)
  }
  const groupSizes = Object.keys(GROUPS).map(
    (g) => people.filter(({ group }) => group === g).length,
  )
  if (new Set(groupSizes).size > 1) {
    parts.push(`**Bốn nhóm chưa đều nhau (${groupSizes.join(', ')} người).**\n`)
  }

  const overall = timeRatio(people, is3D, is2D)
  const ratioRow = (name, { n, ratio, low, high, p }) => [
    name,
    n,
    number(ratio),
    `${number(low)} tới ${number(high)}`,
    pValue(p),
  ]
  const oneTask = (task) =>
    timeRatio(
      people,
      (t) => is3D(t) && t.task === task,
      (t) => is2D(t) && t.task === task,
    )
  const perfect = people.filter(({ tasks }) => tasks.every(({ passed }) => passed))
  const rows = [
    ratioRow('**Cả hai việc (kết quả chính)**', overall),
    ratioRow('Việc 1, rạp phim: tìm ghế theo đề', oneTask(1)),
    ratioRow('Việc 2, nhà hát: chọn ghế theo ý thích', oneTask(2)),
  ]
  if (perfect.length > 1) {
    rows.push(ratioRow('Chỉ người đạt cả bốn việc', timeRatio(perfect, is3D, is2D)))
  }
  parts.push('**Kết luận theo luật đã chốt**\n', `- ${verdict(overall)}\n`)
  parts.push(
    table(['So sánh', 'Số người', 'Thời gian 3D / 2D', 'Khoảng tin cậy 95%', ''], rows) + '\n',
    'Lớn hơn 1 là 3D lâu hơn. Chỉ dòng đầu được dùng để kết luận.\n',
  )

  const all = people.flatMap(({ tasks }) => tasks)
  const cells = (pick) => {
    const tasks = all.filter(pick)
    const confident = tasks.filter(({ confidence }) => confidence !== null)
    return [
      number(Math.exp(mean(tasks.map(({ seconds }) => Math.log(seconds)))), 1),
      `${tasks.filter(({ passed }) => passed).length}/${tasks.length}`,
      number(mean(tasks.map(({ ease }) => ease)), 1),
      confident.length > 0 ? number(mean(confident.map(({ confidence }) => confidence)), 1) : '',
    ]
  }
  parts.push(
    table(
      ['', 'Trung bình nhân (giây)', 'Đạt', 'Dễ (1 tới 7)', 'Tự tin về ghế (1 tới 7)'],
      [1, 2].flatMap((task) =>
        ['3D', '2D'].map((view) => [
          `Việc ${task}, ${view}`,
          ...cells((t) => t.view === view && t.task === task),
        ]),
      ),
    ) + '\n',
  )

  const gapOf = (key, pick) =>
    tInterval(
      people.map(({ tasks }) => {
        const score = (view) =>
          mean(tasks.filter((t) => t.view === view && pick(t)).map((t) => t[key]))
        return score('3D') - score('2D')
      }),
    )
  const say = ({ mean, low, high }) => `${number(mean)} (${number(low)} tới ${number(high)})`
  const second = timeRatio(
    people,
    ({ turn }) => turn === 2,
    ({ turn }) => turn === 1,
  )
  parts.push(
    `- Điểm dễ, 3D trừ 2D: ${say(gapOf('ease', () => true))}.`,
    `- Điểm tự tin về ghế ở việc 2, 3D trừ 2D: ${say(gapOf('confidence', (t) => t.task === 2))}.`,
    `- Quen tay: lượt sau mất ${number(second.ratio)} lần thời gian lượt trước (${number(second.low)} tới ${number(second.high)}).`,
  )
  const looks = all.filter(is3D).flatMap((task) => task.looks ?? [])
  if (looks.length > 0) {
    parts.push(
      `- Ngồi thử hoặc so sánh khi dùng 3D: trung bình ${number(mean(looks), 1)} lần mỗi việc, ${looks.filter((n) => n > 0).length}/${looks.length} việc có dùng.`,
    )
  }
  const votes = Map.groupBy(people, ({ preference }) => preference || 'chưa ghi')
  const said = [...votes].map(([answer, list]) => `${answer} ${list.length} người`)
  parts.push(`- Thích dùng cách nào hơn: ${said.join(', ')}.\n`)
  return parts.join('\n')
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  if (!process.argv[2]) {
    console.error('Cách dùng: node khao-sat/phan-tich-thoi-gian.mjs <phiếu đo dạng csv>')
    process.exit(1)
  }
  console.log(report(readTable(process.argv[2])))
}
