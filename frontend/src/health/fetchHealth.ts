export type Health = {
  status: 'UP' | 'DOWN'
  database: 'UP' | 'DOWN'
  schemaVersion: string | null
  databaseTime: string | null
}

function isHealth(body: unknown): body is Health {
  if (typeof body !== 'object' || body === null || !('status' in body)) return false
  return body.status === 'UP' || body.status === 'DOWN'
}

/** Trả về cả khi backend báo DOWN (503); chỉ ném lỗi khi không nhận được câu trả lời hợp lệ. */
export async function fetchHealth(signal?: AbortSignal): Promise<Health> {
  const response = await fetch('/api/health', { signal })
  if (!response.ok && response.status !== 503) {
    throw new Error(`Health check failed with HTTP ${response.status}`)
  }
  const body: unknown = await response.json()
  if (!isHealth(body)) throw new Error('Health check returned an unexpected body')
  return body
}
