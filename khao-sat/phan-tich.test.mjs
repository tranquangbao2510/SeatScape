// Đứng ở thư mục gốc:  node --test khao-sat/phan-tich.test.mjs
// Mọi câu trả lời trong file này đều là giả, bịa ra để biết trước đáp án.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import * as seatStudy from './phan-tich-ghe.mjs'
import * as timeStudy from './phan-tich-thoi-gian.mjs'
import { fakeSurvey, fakeTimes, titleOf } from './tao-du-lieu-gia.mjs'
import {
  FAKE_COLUMN,
  holm,
  kendall,
  parseCsv,
  readTable,
  TRIAL_COLUMN,
  tInterval,
  tTwoSided,
} from './thong-ke.mjs'

const here = (name) => new URL(name, import.meta.url)
const book = JSON.parse(readFileSync(here('bo-cau-hoi.json'), 'utf8'))
const near = (actual, expected, tolerance = 1e-3) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} không gần ${expected}`)

function load(text) {
  const folder = mkdtempSync(join(tmpdir(), 'khao-sat-'))
  try {
    writeFileSync(join(folder, 'GIA.csv'), text)
    return readTable(join(folder, 'GIA.csv'))
  } finally {
    rmSync(folder, { recursive: true })
  }
}

test('bộ câu hỏi đúng luật chọn ghế, câu nào cũng có ảnh và có trong bản để chép', () => {
  const questions = readFileSync(here('cau-hoi-google-forms.md'), 'utf8')
  for (const { seats, pairs, nearerIsBetter } of book.venues) {
    const seat = new Map(seats.map((s) => [s.id, s]))
    const main = pairs.filter(({ kind }) => kind === 'chinh')
    assert.equal(main.length, 16)
    for (const { id } of seats) {
      assert.equal(main.filter(({ a, b }) => a === id || b === id).length, 4)
    }
    const ordered = main.map(({ a, b }) =>
      [seat.get(a), seat.get(b)].sort((x, y) => y.score - x.score),
    )
    for (const [better, worse] of ordered) {
      assert.ok(better.score - worse.score >= 5)
      assert.ok(better.visibleScore - worse.visibleScore >= 5)
    }
    const against = (loses) => ordered.filter(([better, worse]) => loses(better, worse)).length
    assert.ok(against((x, y) => x.distance > y.distance === nearerIsBetter) >= 5)
    assert.ok(against((x, y) => Math.abs(x.offAxisAngle) >= Math.abs(y.offAxisAngle)) >= 5)
    assert.equal(main.filter(({ a, b }) => seat.get(a).score > seat.get(b).score).length, 8)
  }
  for (const id of [...book.venues.flatMap(({ pairs }) => pairs.map((p) => p.id)), 'K01']) {
    assert.ok(existsSync(here(`anh/${id}.jpg`)), `thiếu ảnh ${id}`)
    assert.ok(questions.includes(titleOf(id)), `thiếu câu ${id}`)
  }
})

test('đọc được CSV có dấu phẩy, ngoặc kép, xuống dòng trong ô và CSV dấu chấm phẩy', () => {
  assert.deepEqual(parseCsv('a,"b, ""c""\nd"\r\n1,2\n\n'), [
    ['a', 'b, "c"\nd'],
    ['1', '2'],
  ])
  assert.deepEqual(load('\uFEFFx;y\n1,5;2\n').rows, [{ x: '1,5', y: '2' }])
})

test('các phép thống kê khớp với bảng tra và bài tính tay', () => {
  near(tTwoSided(2.0687, 23), 0.05, 1e-4)
  near(tTwoSided(12.706, 1), 0.05, 1e-4)
  const { mean, low, high } = tInterval([1, 2, 3, 4, 5])
  near(mean, 3)
  // 2,7764 * căn(2,5 / 5) = 1,9632
  near(low, 3 - 1.9632)
  near(high, 3 + 1.9632)
  assert.deepEqual(holm([0.03, 0.01]), [0.03, 0.02])
  assert.deepEqual(holm([0.04, 0.03]), [0.06, 0.06])
  assert.equal(kendall([1, 2, 3], [10, 20, 30]), 1)
  near(kendall([1, 2, 3], [10, 30, 20]), 1 / 3)
  // Hai ghế, 3 chọi 1, mỗi bên cộng nửa lượt: 3,5 / 1,5.
  const [first, second] = seatStudy.bradleyTerry(2, [{ a: 0, b: 1, forA: 3, forB: 1 }])
  near(first / second, 3.5 / 1.5)
  // Ba người, hai cặp. Người thứ ba khác hai người kia ở cặp đầu, còn cặp sau thì ai cũng như ai.
  assert.deepEqual(
    seatStudy.agreementWithOthers([
      [1, 1],
      [1, 1],
      [0, 1],
    ]),
    [0.75, 0.75, 0.5],
  )
})

test('loại đúng phiếu hỏng và đếm theo lý do', () => {
  const sheet = load(fakeSurvey(6, 0.1))
  const consent = sheet.headers.find((header) => header.includes('đồng ý'))
  sheet.rows[0][consent] = 'Không'
  sheet.rows[1][titleOf('K01')] = 'Ảnh A'
  sheet.rows[2][titleOf('N05')] = ''
  for (const { pairs } of book.venues) {
    for (const { id } of pairs) sheet.rows[3][titleOf(id)] = 'Ảnh A'
  }
  const { people, dropped } = seatStudy.clean(sheet)
  assert.equal(people.length, 2)
  assert.deepEqual([...dropped.values()], [1, 1, 1, 1])
  assert.throws(() => {
    const headers = sheet.headers.filter((header) => !header.startsWith('R07'))
    seatStudy.clean({ ...sheet, headers })
  }, /R07/)
})

test('luôn chọn theo điểm thì khớp 100%, chọn ngược thì ra kết luận ngược', () => {
  const analyse = (pull) => {
    const { people } = seatStudy.clean(load(fakeSurvey(40, pull)))
    return book.venues.map((venue) => seatStudy.analyse(venue, people))
  }
  for (const result of analyse(100)) {
    assert.equal(result.formula.mean, 1)
    assert.equal(result.consistency, 1)
    // Mới hỏi 16 trên 28 cặp, nên hai ghế chưa so trực tiếp vẫn có thể đổi hạng cho nhau.
    assert.ok(result.tau > 0.8)
    assert.match(seatStudy.verdict(result.formula, 0), /khớp/)
    assert.ok(result.distance.gap.low > 0)
  }
  for (const result of analyse(-100)) {
    assert.equal(result.formula.mean, 0)
    assert.match(seatStudy.verdict(result.formula, 0), /ngược/)
  }
})

test('chọn bừa thì hiếm khi báo nhầm là công thức khớp', () => {
  let wrong = 0
  const runs = 200
  for (let seed = 1; seed <= runs; seed++) {
    const { people } = seatStudy.clean(load(fakeSurvey(40, 0, seed)))
    const values = book.venues.map(({ seats, pairs }) => {
      const score = new Map(seats.map((seat) => [seat.id, seat.score]))
      const main = pairs.filter(({ kind }) => kind === 'chinh')
      const shares = people.map(
        ({ answers }) =>
          main.filter(
            ({ id, a, b }) => (score.get(a) > score.get(b) ? 'A' : 'B') === answers.get(id),
          ).length / main.length,
      )
      return tInterval(shares, 0.5).p
    })
    if (Math.min(...holm(values)) < 0.05) wrong++
  }
  assert.ok(wrong / runs < 0.1, `báo nhầm ${wrong} trên ${runs} lần`)
})

test('đo thời gian: tìm lại được đúng tỉ số đã cài vào', () => {
  const people = timeStudy.readPeople(load(fakeTimes(1.5, 0)))
  assert.equal(people.length, 24)
  const is = (view) => (t) => t.view === view
  near(timeStudy.timeRatio(people, is('3D'), is('2D')).ratio, 1.5, 0.01)
  assert.match(timeStudy.report(load(fakeTimes(1.5))), /lâu hơn\*\* 2D/)
  assert.match(timeStudy.report(load(fakeTimes(0.6))), /nhanh hơn\*\* 2D/)
})

test('phiếu đo thời gian ghi sai thì dừng, người chưa làm thì bỏ qua', () => {
  const sheet = () => load(fakeTimes(1.2))
  const wrongGroup = sheet()
  wrongGroup.rows[0].nhom = wrongGroup.rows[0].nhom === '1' ? '2' : '1'
  assert.throws(() => timeStudy.readPeople(wrongGroup), /P01.*nhóm/)
  const tooLong = sheet()
  tooLong.rows[5].giay = '181'
  assert.throws(() => timeStudy.readPeople(tooLong), /P02.*giay/)
  const notYet = sheet()
  for (const row of notYet.rows.slice(0, 4)) row.giay = ''
  assert.equal(timeStudy.readPeople(notYet).length, 23)
})

test('bỏ dở thì được đếm, không tính vào kết quả', () => {
  const sheet = load(fakeTimes(1.2))
  sheet.rows.push({
    ...sheet.rows[0],
    ma_nguoi: 'P01-bo-do-1',
    giay: '',
    ghi_chu: 'bỏ dở',
  })
  assert.match(timeStudy.report(sheet), /24 người đã làm, 1 lần bỏ dở/)
})

test('chạy thử luôn kèm cảnh báo, để lẫn với đo thật thì dừng', () => {
  const real = fakeTimes(1.3).replaceAll(FAKE_COLUMN, 'x')
  const trial = real.replace('"x"', `"${TRIAL_COLUMN}"`).replaceAll('"P', '"THU')
  assert.match(timeStudy.report(load(trial)), /CHẠY THỬ/)
  assert.doesNotMatch(timeStudy.report(load(real)), /CHẠY THỬ/)
  assert.throws(() => timeStudy.report(load(real.replaceAll('"P07"', '"THU7"'))), /THU7.*lẫn/)
  assert.throws(() => timeStudy.report(load(trial.replaceAll('"THU07"', '"P07"'))), /P07.*lẫn/)
})

test('dữ liệu giả luôn kèm cảnh báo, dữ liệu không có cột đó thì không', () => {
  const survey = load(fakeSurvey(40, 0.1))
  assert.match(seatStudy.report(survey), /DỮ LIỆU GIẢ/)
  assert.match(timeStudy.report(load(fakeTimes(1.3))), /DỮ LIỆU GIẢ/)
  assert.ok(!load(fakeSurvey(2, 0).replaceAll(FAKE_COLUMN, 'x')).isFake)
})
