import { CanvasTexture, SRGBColorSpace } from 'three'

const WIDTH = 1536

/** Dãy núi chạy ngang ảnh. Hai sóng sin chồng nhau cho đường viền tự nhiên mà lần nào cũng giống. */
function drawMountains(
  context: CanvasRenderingContext2D,
  height: number,
  { color, base, peak, phase }: { color: string; base: number; peak: number; phase: number },
) {
  context.fillStyle = color
  context.beginPath()
  context.moveTo(0, height)
  for (let x = 0; x <= WIDTH; x += 8) {
    const t = x / WIDTH
    const wave = Math.sin(t * 9 + phase) * 0.6 + Math.sin(t * 23 + phase * 2) * 0.4
    context.lineTo(x, height * (base - peak * wave))
  }
  context.lineTo(WIDTH, height)
  context.fill()
}

/** Hình trên màn chiếu: cảnh hoàng hôn tự vẽ, không dùng ảnh hay phim của ai. */
export function createScreenTexture(aspect: number): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = Math.round(WIDTH / aspect)
  const { height } = canvas
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D is not available')

  const sky = context.createLinearGradient(0, 0, 0, height)
  sky.addColorStop(0, '#1d2b5e')
  sky.addColorStop(0.45, '#b3588a')
  sky.addColorStop(0.75, '#ffb36b')
  context.fillStyle = sky
  context.fillRect(0, 0, WIDTH, height)

  context.fillStyle = '#fff0c9'
  context.beginPath()
  context.arc(WIDTH / 2, height * 0.56, height * 0.11, 0, Math.PI * 2)
  context.fill()

  drawMountains(context, height, { color: '#7d4a78', base: 0.7, peak: 0.07, phase: 1 })
  drawMountains(context, height, { color: '#46315f', base: 0.8, peak: 0.06, phase: 3 })
  drawMountains(context, height, { color: '#1c1b3a', base: 0.91, peak: 0.05, phase: 5 })

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
