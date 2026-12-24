/** Backend trả lời, nhưng là một lỗi. */
export class ApiError extends Error {
  readonly status: number
  /** Phần giải thích của backend, `null` nếu không có hoặc không phải JSON. */
  readonly body: unknown
  /** Phải chờ bao nhiêu giây mới được gọi tiếp, `null` nếu backend không nói. */
  readonly retryAfter: number | null

  constructor(
    path: string,
    status: number,
    body: unknown = null,
    retryAfter: number | null = null,
  ) {
    super(`${path} failed with HTTP ${status}`)
    this.status = status
    this.body = body
    this.retryAfter = retryAfter
  }
}

export async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal })
  if (!response.ok) throw await toError(path, response)
  return (await response.json()) as T
}

export async function getBlob(path: string, signal?: AbortSignal): Promise<Blob> {
  const response = await fetch(path, { signal })
  if (!response.ok) throw await toError(path, response)
  return response.blob()
}

async function toError(path: string, response: Response) {
  const body: unknown = await response.json().catch(() => null)
  return new ApiError(
    path,
    response.status,
    body,
    Number(response.headers.get('Retry-After')) || null,
  )
}

const csrfToken = () => /(?:^|; )XSRF-TOKEN=([^;]*)/.exec(document.cookie)?.[1]

/**
 * Gửi yêu cầu có thay đổi dữ liệu. Phải kèm mã trong cookie XSRF-TOKEN, thứ mà trang web khác không
 * đọc được, để backend biết yêu cầu đến từ chính trang này.
 */
async function send(
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: URLSearchParams | object,
  signal?: AbortSignal,
): Promise<Response> {
  // Backend đặt cookie này ở mọi câu trả lời. Chưa có thì hỏi một câu bất kỳ để lấy.
  if (!csrfToken()) await fetch('/api/auth/me', { signal })
  const isForm = body instanceof URLSearchParams
  const response = await fetch(path, {
    method,
    signal,
    headers: {
      'X-XSRF-TOKEN': csrfToken() ?? '',
      ...(body && !isForm && { 'Content-Type': 'application/json' }),
    },
    body: isForm ? body : body && JSON.stringify(body),
  })
  if (!response.ok) throw await toError(path, response)
  return response
}

export const post = (path: string, body?: URLSearchParams | object, signal?: AbortSignal) =>
  send('POST', path, body, signal)

export const put = (path: string, body: object, signal?: AbortSignal) =>
  send('PUT', path, body, signal)

export const del = (path: string, signal?: AbortSignal) => send('DELETE', path, undefined, signal)
