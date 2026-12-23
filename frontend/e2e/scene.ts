import { expect, type Page } from '@playwright/test'
import { MathUtils, PerspectiveCamera, Vector3 } from 'three'
import { OVERVIEW_FOV, overviewView } from '../src/venue/scene/overview'
import { roomSize } from '../src/venue/scene/roomSize'
import type { Seat, VenueLayout } from '../src/venue/venueLayout'

export const VIEWPORT = { width: 1280, height: 720 }

/** Tự tính ghế nằm ở pixel nào khi đứng ở góc ban đầu, độc lập với phần nhận cú bấm của app. */
export function pixelOf(seat: Seat, layout: VenueLayout) {
  const aspect = VIEWPORT.width / VIEWPORT.height
  const { position, target } = overviewView(roomSize(layout), aspect)
  const camera = new PerspectiveCamera(OVERVIEW_FOV, aspect)
  camera.position.copy(position)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  // Nửa trên của lưng ghế, chỗ không bị ghế nào che. Ghế ở khán đài cong quay theo `yaw`.
  const back = new Vector3(0, 0.95, 0.25).applyAxisAngle(
    new Vector3(0, 1, 0),
    MathUtils.degToRad(seat.yaw),
  )
  const point = back.add(new Vector3(seat.x, seat.y, seat.z)).project(camera)
  return {
    x: ((point.x + 1) / 2) * VIEWPORT.width,
    y: ((1 - point.y) / 2) * VIEWPORT.height,
  }
}

export const takeScene = (page: Page) =>
  page.screenshot({ clip: { x: 300, y: 120, width: 680, height: 400 }, scale: 'css' })

export async function waitUntilStill(page: Page): Promise<Buffer> {
  let last = await takeScene(page)
  await expect(async () => {
    const next = await takeScene(page)
    const isStill = next.equals(last)
    last = next
    expect(isStill).toBe(true)
  }).toPass()
  return last
}
