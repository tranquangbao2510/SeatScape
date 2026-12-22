export function hasWebGL(): boolean {
  const context = document.createElement('canvas').getContext('webgl2')
  // Trình duyệt giới hạn số context WebGL đang mở, nên thử xong phải trả lại ngay.
  context?.getExtension('WEBGL_lose_context')?.loseContext()
  return context !== null
}
