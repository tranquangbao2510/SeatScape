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

/** Trên góc này thì điểm cỡ màn hình bị trừ vì quá lớn, dưới thì vì quá nhỏ. */
const IDEAL_SCREEN_ANGLE = 43

const format = (value: number) =>
  Math.abs(value).toLocaleString('vi-VN', { maximumFractionDigits: 1 })

function screenSize({ horizontalAngle, scores }: SeatView): string {
  if (scores.horizontalAngle >= 80) return 'màn hình vừa tầm mắt'
  const degree = scores.horizontalAngle >= 50 ? 'hơi' : 'quá'
  return `màn hình ${degree} ${horizontalAngle > IDEAL_SCREEN_ANGLE ? 'lớn' : 'nhỏ'}`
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
  // Bốn mức của UNIC: tốt, chấp nhận được, kém, không đạt.
  if (scores.cValueMm >= 100) return 'không bị che'
  if (scores.cValueMm >= 60) return 'ít bị che'
  return scores.cValueMm >= 20 ? 'có thể bị che một phần' : 'dễ bị che'
}

function clearance(cValueMm: number | null): string {
  if (cValueMm === null) return ''
  if (cValueMm === 0) return ', tầm nhìn ngang mắt người trước'
  return cValueMm < 0
    ? `, tầm nhìn thấp hơn mắt người trước ${format(cValueMm)} mm`
    : `, tầm nhìn cao hơn mắt người trước ${format(cValueMm)} mm`
}

/** Vì sao ghế được từng đó điểm: mỗi tiêu chí một dòng, có lời và số đo. */
export function reasons(view: SeatView) {
  const { scores } = view
  return [
    {
      name: 'Cỡ màn hình',
      detail: `${screenSize(view)}, chiếm ${format(view.horizontalAngle)}°`,
      score: scores.horizontalAngle,
    },
    {
      name: 'Độ lệch',
      detail: `${sideways(view)}, ${format(view.offAxisAngle)}°`,
      score: scores.offAxisAngle,
    },
    {
      name: 'Ngước hay cúi',
      detail: `${headTilt(view)}, ${tilt(view.elevationAngle)}`,
      score: scores.elevationAngle,
    },
    {
      name: 'Che khuất',
      detail: headInFront(view) + clearance(view.cValueMm),
      score: scores.cValueMm,
    },
  ]
}

/** Một câu ngắn, ví dụ "màn hình vừa tầm mắt, hơi lệch trái, ít bị che". */
export function summarize(view: SeatView): string {
  const parts = [screenSize(view), sideways(view), headInFront(view)]
  if (view.scores.elevationAngle < 80) parts.push(headTilt(view))
  return parts.join(', ')
}

export function distanceText(view: SeatView): string {
  return `Cách tâm màn hình ${format(view.distance)} m`
}
