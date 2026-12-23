import type { SeatView, VenueLayout } from './venueLayout'

export const testView: SeatView = {
  distance: 10.25,
  horizontalAngle: 45.5,
  offAxisAngle: -18.8,
  elevationAngle: 4.4,
  cValueMm: 176,
  scores: {
    distance: null,
    horizontalAngle: 100,
    offAxisAngle: 78,
    elevationAngle: 94,
    cValueMm: 81,
  },
  score: 89,
}

/** Phòng nhỏ dùng trong test: mỗi hàng hai ghế, ở x = -1 và x = 1. */
export function cinemaLayout(rows: number): VenueLayout {
  const indexes = Array.from({ length: rows }, (_, i) => i)
  const row = (i: number) => String.fromCharCode(65 + i)
  return {
    code: 'test',
    name: 'Phòng thử',
    revision: 1,
    type: 'CINEMA',
    outdoor: false,
    eyeHeight: 1.2,
    focus: { x: 0, y: 3, z: 0, width: 10, height: 4 },
    stage: null,
    sections: [{ code: 'MAIN', seatType: 'ROCKER' }],
    formulaVersion: 'test-1',
    tiers: indexes.map((i) => ({
      shape: 'STRAIGHT',
      section: 'MAIN',
      row: row(i),
      y: i * 0.5,
      frontZ: 5 + i,
      backZ: 6 + i,
      leftX: -1.5,
      rightX: 1.5,
      aisles: [{ x: 0, width: 1 }],
    })),
    seats: indexes.flatMap((i) =>
      [-1, 1].map((x, side) => ({
        id: i * 2 + side + 1,
        section: 'MAIN',
        row: row(i),
        number: side + 1,
        x,
        y: i * 0.5,
        z: 5.6 + i,
        yaw: 0,
        segment: side + 1,
        view: testView,
      })),
    ),
  }
}

/** Phòng concert nhỏ: hai khu cong quanh sân khấu, mỗi khu một hàng. */
export function concertLayout(): VenueLayout {
  const sections = [0, 1]
  return {
    ...cinemaLayout(1),
    type: 'CONCERT',
    focus: { x: 0, y: 2.5, z: -2, width: 14, height: 2 },
    stage: { width: 18, depth: 10, height: 1.5 },
    sections: sections.map((i) => ({ code: `Tầng ${i + 1}`, seatType: 'ARENA' })),
    tiers: sections.map((i) => ({
      shape: 'ARC',
      section: `Tầng ${i + 1}`,
      row: 'A',
      y: 2 + i,
      innerRadius: 20 + i,
      outerRadius: 21 + i,
      halfSweep: 60,
      aisles: [0],
      aisleWidth: 1,
    })),
    seats: sections.flatMap((i) =>
      [-30, 30].map((yaw, side) => ({
        id: i * 2 + side + 1,
        section: `Tầng ${i + 1}`,
        row: 'A',
        number: side + 1,
        x: (20.5 + i) * Math.sin((yaw * Math.PI) / 180),
        y: 2 + i,
        z: (20.5 + i) * Math.cos((yaw * Math.PI) / 180),
        yaw,
        segment: side + 1,
        view: testView,
      })),
    ),
  }
}
