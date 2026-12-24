import type { SeatView } from './venueLayout'

/** Mức điểm từ cao xuống thấp, dùng cho màu ghế và chú thích. Màu sáng dần theo điểm. */
export const SCORE_BANDS = [
  { min: 90, label: '90 trở lên', color: '#ffe45c' },
  { min: 80, label: '80 đến 89', color: '#ff9a3d' },
  { min: 70, label: '70 đến 79', color: '#e2467a' },
  { min: 60, label: '60 đến 69', color: '#a453dc' },
  { min: 0, label: 'dưới 60', color: '#5a5fd0' },
] as const
const LOWEST_BAND = SCORE_BANDS[4]

export function bandOf(score: number) {
  return SCORE_BANDS.find((band) => score >= band.min) ?? LOWEST_BAND
}

export const scoreColor = ({ view }: { view: Pick<SeatView, 'score'> }) => bandOf(view.score).color

/** Trên góc này thì điểm cỡ màn hình bị trừ vì quá lớn, dưới thì vì quá nhỏ. */
const IDEAL_SCREEN_ANGLE = 43

const format = (value: number, decimals = 1) =>
  Math.abs(value).toLocaleString('vi-VN', { maximumFractionDigits: decimals })

function screenSize(horizontalAngle: number, score: number): string {
  if (score >= 80) return 'màn hình vừa tầm mắt'
  const degree = score >= 50 ? 'hơi' : 'quá'
  return `màn hình ${degree} ${horizontalAngle > IDEAL_SCREEN_ANGLE ? 'lớn' : 'nhỏ'}`
}

function closeness(score: number): string {
  if (score >= 95) return 'rất gần sân khấu'
  if (score >= 80) return 'gần sân khấu'
  if (score >= 60) return 'hơi xa sân khấu'
  return score >= 40 ? 'xa sân khấu' : 'rất xa sân khấu'
}

/** Thấy to hay nhỏ. Mỗi loại khán phòng chỉ chấm một trong hai: khoảng cách hoặc cỡ màn hình. */
function size({ distance, horizontalAngle, scores }: SeatView) {
  if (scores.distance !== null) {
    const words = closeness(scores.distance)
    // Đủ hai số lẻ như lúc chấm, để cầm số này tính tay cũng ra đúng điểm.
    const measure = `cách ${format(distance, 2)} m`
    return { name: 'Khoảng cách', words, measure, score: scores.distance }
  }
  const score = scores.horizontalAngle ?? 0
  const words = screenSize(horizontalAngle, score)
  return {
    name: 'Cỡ màn hình',
    words,
    measure: `chiếm ${format(horizontalAngle)}°`,
    score,
  }
}

function sideways({ offAxisAngle, scores }: SeatView): string {
  if (offAxisAngle === 0) return 'chính giữa'
  if (scores.offAxisAngle >= 95) return 'gần chính giữa'
  const side = offAxisAngle < 0 ? 'trái' : 'phải'
  if (scores.offAxisAngle >= 75) return `hơi lệch ${side}`
  return scores.offAxisAngle >= 50 ? `lệch ${side}` : `lệch ${side} nhiều`
}

function headTilt({ elevationAngle, scores }: SeatView): string {
  if (scores.elevationAngle >= 95) return 'gần ngang tầm mắt'
  if (scores.elevationAngle >= 80) return elevationAngle > 0 ? 'ngước nhẹ' : 'nhìn xuống nhẹ'
  const direction = elevationAngle > 0 ? 'phải ngước lên' : 'phải nhìn xuống'
  return scores.elevationAngle >= 50 ? direction : `${direction} nhiều`
}

function tilt(elevationAngle: number): string {
  if (elevationAngle === 0) return '0°'
  return `${elevationAngle < 0 ? 'xuống' : 'lên'} ${format(elevationAngle)}°`
}

function headInFront({ cValueMm, scores }: SeatView): string {
  if (cValueMm === null) return 'không có ai phía trước'
  // Rạp phim: bốn mức của UNIC là tốt, chấp nhận được, kém, không đạt.
  if (scores.cValueMm >= 100) return 'không bị che'
  if (scores.cValueMm >= 60) return 'ít bị che'
  return scores.cValueMm >= 20 ? 'có thể bị che một phần' : 'dễ bị che'
}

function clearance(cValueMm: number | null): string {
  if (cValueMm === null) return ''
  if (cValueMm === 0) return 'tầm nhìn ngang mắt người trước'
  return cValueMm < 0
    ? `tầm nhìn thấp hơn mắt người trước ${format(cValueMm)} mm`
    : `tầm nhìn cao hơn mắt người trước ${format(cValueMm)} mm`
}

/** Vì sao ghế được từng đó điểm: mỗi tiêu chí một dòng, có lời và số đo. Không đo được thì để trống. */
export function reasons(view: SeatView) {
  const { scores } = view
  return [
    size(view),
    {
      name: 'Độ lệch',
      words: sideways(view),
      measure: `${format(view.offAxisAngle)}°`,
      score: scores.offAxisAngle,
    },
    {
      name: 'Ngước hay cúi',
      words: headTilt(view),
      measure: tilt(view.elevationAngle),
      score: scores.elevationAngle,
    },
    {
      name: 'Che khuất',
      words: headInFront(view),
      measure: clearance(view.cValueMm),
      score: scores.cValueMm,
    },
  ]
}

/** Một câu ngắn, ví dụ "màn hình vừa tầm mắt, hơi lệch trái, ít bị che". */
export function summarize(view: SeatView): string {
  const parts = [size(view).words, sideways(view), headInFront(view)]
  if (view.scores.elevationAngle < 80) parts.push(headTilt(view))
  return parts.join(', ')
}

export const distanceOf = (view: SeatView) => `cách ${format(view.distance)} m`

/** Khoảng cách chỉ để biết thêm. Đã được chấm điểm thì có dòng riêng trong bảng rồi. */
export function distanceText(view: SeatView): string {
  return view.scores.distance === null ? `Cách tâm màn hình ${format(view.distance)} m. ` : ''
}
