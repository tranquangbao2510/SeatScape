import type { RowEnds, SeatingPlan, Section } from './plan'

/** Các ô số của một khu, giữ nguyên chữ người dùng gõ để gõ dở vẫn không mất. */
export type ZoneNumbers = {
  price: string
  rows: string
  seatsPerRow: string
  aisles: string
  distance: string
  centerX: string
  sweepDegrees: string
  seatSpacing: string
  rowDepth: string
  aisleWidth: string
  firstRowY: string
  riserHeight: string
}

export type ZoneForm = ZoneNumbers & {
  key: number
  shape: Section['shape']
  name: string
  rowEnds: RowEnds
}

export type FieldName = keyof ZoneNumbers | 'name'

type Field = {
  name: keyof ZoneNumbers
  label: string
  min: number
  max: number
  /** Bấm mũi tên thì tăng giảm chừng này. 1 nghĩa là chỉ nhận số nguyên. */
  step: number
  /** Bỏ trống là khu thẳng hay cong đều có. */
  shape?: Section['shape']
  /** Nằm trong phần "Khoảng cách và độ cao". */
  isDetail?: boolean
}

export const MAX_ZONES = 12
export const MAX_NAME_LENGTH = 24

/** Giới hạn ở đây không rộng hơn giới hạn của backend, trừ giới hạn phải tính cả sân mới biết. */
export const FIELDS: Field[] = [
  { name: 'price', label: 'Giá vé (đồng)', min: 0, max: 100_000_000, step: 1 },
  { name: 'rows', label: 'Số hàng', min: 1, max: 100, step: 1 },
  { name: 'seatsPerRow', label: 'Ghế mỗi hàng', min: 1, max: 200, step: 1, shape: 'STRAIGHT' },
  { name: 'sweepDegrees', label: 'Góc ôm sân khấu (độ)', min: 5, max: 180, step: 5, shape: 'ARC' },
  { name: 'aisles', label: 'Số lối đi', min: 0, max: 12, step: 1 },
  { name: 'distance', label: 'Cách sân khấu (m)', min: 2, max: 100, step: 0.5 },
  {
    name: 'centerX',
    label: 'Lệch sang phải (m)',
    min: -60,
    max: 60,
    step: 0.5,
    shape: 'STRAIGHT',
  },
  { name: 'seatSpacing', label: 'Ghế cách ghế (m)', min: 0.5, max: 2, step: 0.05, isDetail: true },
  { name: 'rowDepth', label: 'Hàng cách hàng (m)', min: 0.95, max: 3, step: 0.05, isDetail: true },
  { name: 'aisleWidth', label: 'Lối đi rộng (m)', min: 1.1, max: 5, step: 0.1, isDetail: true },
  { name: 'firstRowY', label: 'Hàng đầu cao (m)', min: 0, max: 10, step: 0.1, isDetail: true },
  {
    name: 'riserHeight',
    label: 'Mỗi hàng cao thêm (m)',
    min: 0,
    max: 1,
    step: 0.05,
    isDetail: true,
  },
]

const NEW_ZONE: Omit<ZoneForm, 'key' | 'name' | 'distance'> = {
  shape: 'STRAIGHT',
  price: '500000',
  rows: '5',
  seatsPerRow: '20',
  aisles: '1',
  centerX: '0',
  sweepDegrees: '60',
  seatSpacing: '0.55',
  rowDepth: '0.95',
  aisleWidth: '1.5',
  firstRowY: '0',
  riserHeight: '0',
  rowEnds: 'OPEN',
}

/** Chia hàng ghế thành các dãy đều nhau, cân hai bên. Trả về số ghế đứng ngay trước mỗi lối đi. */
export function evenAisles(seats: number, aisles: number): number[] {
  return Array.from({ length: aisles }, (_, i) => {
    const fromLeft = i + 1
    const fromRight = aisles - i
    const share = seats / (aisles + 1)
    return fromLeft <= fromRight
      ? Math.round(share * fromLeft)
      : seats - Math.round(share * fromRight)
  })
}

export function toForms({ sections, prices }: SeatingPlan): ZoneForm[] {
  return sections.map((section, key) => {
    const common = {
      ...NEW_ZONE,
      key,
      name: section.code,
      price: String(prices[section.code]),
      rows: String(section.rows),
      seatSpacing: String(section.seatSpacing),
      rowDepth: String(section.rowDepth),
      aisleWidth: String(section.aisleWidth),
      firstRowY: String(section.firstRowY),
      riserHeight: String(section.riserHeight),
      rowEnds: section.rowEnds,
    }
    return section.shape === 'STRAIGHT'
      ? {
          ...common,
          shape: 'STRAIGHT',
          seatsPerRow: String(section.seatsPerRow),
          aisles: String(section.aislesAfterSeat.length),
          distance: String(section.firstRowZ),
          centerX: String(section.centerX),
        }
      : {
          ...common,
          shape: 'ARC',
          aisles: String(section.blocks - 1),
          distance: String(section.firstRowRadius),
          sweepDegrees: String(section.sweepDegrees),
        }
  })
}

/** Khu mới có tên chưa ai dùng, nằm sau mọi khu khác. */
export function newZone(zones: ZoneForm[], distance: number): ZoneForm {
  const names = new Set(zones.map((zone) => zone.name.trim()))
  let number = zones.length + 1
  while (names.has(`Khu ${number}`)) number += 1
  return {
    ...NEW_ZONE,
    key: Math.max(0, ...zones.map((zone) => zone.key)) + 1,
    name: `Khu ${number}`,
    distance: String(distance),
  }
}

export type ZoneProblems = Partial<Record<FieldName, string>>

const inShape = (zone: ZoneForm) => (field: Field) => !field.shape || field.shape === zone.shape

export const fieldsOf = (zone: ZoneForm) => FIELDS.filter(inShape(zone))

function numberProblem(text: string, { min, max, step }: Field): string | undefined {
  const value = Number(text)
  if (text.trim() === '' || !Number.isFinite(value)) return 'Phải là một số'
  if (step === 1 && !Number.isInteger(value)) return 'Phải là số nguyên'
  if (value < min || value > max) {
    return `Từ ${min.toLocaleString('vi-VN')} đến ${max.toLocaleString('vi-VN')}`
  }
}

/** Mỗi khu một mục, rỗng là khu đó không có gì sai. */
export function problemsOf(zones: ZoneForm[]): ZoneProblems[] {
  return zones.map((zone) => {
    const problems: ZoneProblems = {}
    const name = zone.name.trim()
    if (!name) problems.name = 'Chưa có tên'
    else if (name.length > MAX_NAME_LENGTH) problems.name = `Tối đa ${MAX_NAME_LENGTH} ký tự`
    else if (zones.some((other) => other !== zone && other.name.trim() === name)) {
      problems.name = 'Trùng tên với khu khác'
    } else if (name === 'MAIN') problems.name = 'Tên này app dùng cho việc khác'
    for (const field of fieldsOf(zone)) {
      const problem = numberProblem(zone[field.name], field)
      if (problem) problems[field.name] = problem
    }
    if (
      zone.shape === 'STRAIGHT' &&
      !problems.aisles &&
      !problems.seatsPerRow &&
      Number(zone.aisles) >= Number(zone.seatsPerRow)
    ) {
      problems.aisles = 'Phải ít hơn số ghế mỗi hàng'
    }
    return problems
  })
}

/** Chỉ gọi khi `problemsOf` không thấy gì sai. */
export function toPlan(zones: ZoneForm[]): SeatingPlan {
  const sections = zones.map((zone): Section => {
    const common = {
      code: zone.name.trim(),
      seatType: 'FOLDING' as const,
      rows: Number(zone.rows),
      firstRowY: Number(zone.firstRowY),
      rowDepth: Number(zone.rowDepth),
      riserHeight: Number(zone.riserHeight),
      seatSpacing: Number(zone.seatSpacing),
      aisleWidth: Number(zone.aisleWidth),
      rowEnds: zone.rowEnds,
    }
    const aisles = Number(zone.aisles)
    if (zone.shape === 'ARC') {
      return {
        ...common,
        shape: 'ARC',
        firstRowRadius: Number(zone.distance),
        sweepDegrees: Number(zone.sweepDegrees),
        blocks: aisles + 1,
      }
    }
    const seatsPerRow = Number(zone.seatsPerRow)
    return {
      ...common,
      shape: 'STRAIGHT',
      seatsPerRow,
      firstRowZ: Number(zone.distance),
      centerX: Number(zone.centerX),
      aislesAfterSeat: evenAisles(seatsPerRow, aisles),
    }
  })
  return {
    sections,
    prices: Object.fromEntries(zones.map((zone) => [zone.name.trim(), Number(zone.price)])),
  }
}
