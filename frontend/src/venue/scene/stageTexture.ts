import { CanvasTexture, SRGBColorSpace } from 'three'

const WIDTH = 1536

type Ribbon = {
  color: string
  glow: string
  base: number
  amplitude: number
  thickness: number
  phase: number
}

/** Dải sóng trừu tượng dùng hàm sin cố định để lần nào cũng giống nhau. */
function drawRibbon(context: CanvasRenderingContext2D, height: number, ribbon: Ribbon) {
  const { color, glow, base, amplitude, thickness, phase } = ribbon
  const topPoints: [number, number][] = []
  const bottomPoints: [number, number][] = []

  for (let x = 0; x <= WIDTH; x += 12) {
    const t = x / WIDTH
    const wave =
      Math.sin(t * Math.PI * 3 + phase) * 0.6 + Math.sin(t * Math.PI * 7 - phase * 1.7) * 0.4
    const pinch = 0.55 + 0.45 * Math.sin(t * Math.PI)
    const centerY = height * (base - amplitude * wave)
    const halfBand = height * thickness * pinch
    topPoints.push([x, centerY - halfBand])
    bottomPoints.push([x, centerY + halfBand])
  }

  context.fillStyle = color
  context.beginPath()
  topPoints.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y)
    else context.lineTo(x, y)
  })
  for (let i = bottomPoints.length - 1; i >= 0; i -= 1) {
    const point = bottomPoints[i]
    if (point) context.lineTo(point[0], point[1])
  }
  context.closePath()
  context.fill()

  context.strokeStyle = glow
  context.lineWidth = 3
  context.beginPath()
  topPoints.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x, y)
    else context.lineTo(x, y)
  })
  context.stroke()
}

function drawGlow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  inner: string,
) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, inner)
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, WIDTH, context.canvas.height)
}

/** Hình nền trừu tượng cho màn LED cuối sân khấu, tự vẽ cố định bằng canvas 2D. */
export function createStageTexture(aspect: number): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = Math.max(1, Math.round(WIDTH / aspect))
  const { height } = canvas
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D is not available')

  const background = context.createLinearGradient(0, 0, 0, height)
  background.addColorStop(0, '#09071a')
  background.addColorStop(0.55, '#19103c')
  background.addColorStop(1, '#0b1430')
  context.fillStyle = background
  context.fillRect(0, 0, WIDTH, height)

  drawGlow(context, WIDTH * 0.5, height * 0.72, WIDTH * 0.42, 'rgba(236, 72, 153, 0.52)')
  drawGlow(context, WIDTH * 0.18, height * 0.35, WIDTH * 0.34, 'rgba(34, 211, 238, 0.42)')
  drawGlow(context, WIDTH * 0.82, height * 0.32, WIDTH * 0.34, 'rgba(168, 85, 247, 0.42)')

  // Tia sáng toả ra từ tâm dưới, tạo chiều sâu cho phông sân khấu.
  const originX = WIDTH * 0.5
  const originY = height * 0.85
  const rayLength = Math.hypot(WIDTH, height)
  const rayCount = 11
  for (let i = 0; i < rayCount; i += 1) {
    const angle = -Math.PI + ((i + 0.5) / rayCount) * Math.PI
    const spread = 0.045
    context.fillStyle = i % 2 === 0 ? 'rgba(125, 211, 252, 0.08)' : 'rgba(244, 114, 182, 0.07)'
    context.beginPath()
    context.moveTo(originX, originY)
    context.lineTo(
      originX + Math.cos(angle - spread) * rayLength,
      originY + Math.sin(angle - spread) * rayLength,
    )
    context.lineTo(
      originX + Math.cos(angle + spread) * rayLength,
      originY + Math.sin(angle + spread) * rayLength,
    )
    context.closePath()
    context.fill()
  }

  context.globalCompositeOperation = 'lighter'
  drawRibbon(context, height, {
    color: 'rgba(56, 189, 248, 0.24)',
    glow: 'rgba(125, 211, 252, 0.75)',
    base: 0.42,
    amplitude: 0.12,
    thickness: 0.07,
    phase: 0.6,
  })
  drawRibbon(context, height, {
    color: 'rgba(232, 121, 249, 0.24)',
    glow: 'rgba(245, 163, 255, 0.75)',
    base: 0.54,
    amplitude: 0.11,
    thickness: 0.065,
    phase: 2.3,
  })
  drawRibbon(context, height, {
    color: 'rgba(251, 191, 36, 0.2)',
    glow: 'rgba(253, 224, 71, 0.7)',
    base: 0.66,
    amplitude: 0.09,
    thickness: 0.05,
    phase: 4.1,
  })

  // Chấm sáng rải theo tỉ lệ vàng để tự nhiên mà vẫn hoàn toàn cố định.
  for (let i = 1; i <= 42; i += 1) {
    const x = ((i * 0.61803398875) % 1) * WIDTH
    const y = ((i * 0.38196601125 + Math.sin(i * 1.9) * 0.15 + 1) % 1) * height * 0.85
    const radius = 2 + (i % 4) * 1.6
    context.fillStyle = i % 3 === 0 ? 'rgba(255, 244, 214, 0.65)' : 'rgba(165, 243, 252, 0.55)'
    context.beginPath()
    context.arc(x, y, radius, 0, Math.PI * 2)
    context.fill()
  }
  context.globalCompositeOperation = 'source-over'

  // Đường kẻ ngang mờ tạo cảm giác lưới đèn LED.
  context.fillStyle = 'rgba(0, 0, 0, 0.14)'
  for (let y = 0; y < height; y += 8) {
    context.fillRect(0, y, WIDTH, 2)
  }

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
