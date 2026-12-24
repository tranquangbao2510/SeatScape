import decodeQR from 'qr/decode.js'

/** Thu nhỏ hình lớn hơn chừng này rồi mới đọc. Mã QR của vé vẫn còn thừa rõ. */
const MAX_VIDEO_SIDE = 1280
const MAX_PHOTO_SIDE = 2000

/** Ảnh chụp chỉ đọc một lần nên đọc kỹ hơn từng khung hình của camera, tối đa bấy nhiêu mili giây. */
const PHOTO_EFFORT = { effort: Infinity, timeLimit: 3000 }

type Effort = { effort?: number; timeLimit?: number }

const canvas = document.createElement('canvas')

/** Nội dung mã QR trong hình, `null` nếu không thấy mã nào. */
function read(
  image: CanvasImageSource,
  width: number,
  height: number,
  maxSide: number,
  effort?: Effort,
): string | null {
  const scale = Math.min(1, maxSide / Math.max(width, height))
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  // Camera chưa có khung hình đầu tiên.
  if (canvas.width === 0 || canvas.height === 0) return null
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  try {
    return decodeQR(context.getImageData(0, 0, canvas.width, canvas.height), effort)
  } catch {
    // Thư viện báo lỗi mỗi khi hình không có mã nào đọc được.
    return null
  }
}

export const readQrFromVideo = (video: HTMLVideoElement) =>
  read(video, video.videoWidth, video.videoHeight, MAX_VIDEO_SIDE)

/** File không phải ảnh thì cũng là không có mã. */
export async function readQrFromPhoto(file: File): Promise<string | null> {
  const photo = await createImageBitmap(file).catch(() => null)
  if (!photo) return null
  const code = read(photo, photo.width, photo.height, MAX_PHOTO_SIDE, PHOTO_EFFORT)
  photo.close()
  return code
}
