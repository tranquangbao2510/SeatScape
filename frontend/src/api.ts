/** Backend trả lời, nhưng là một lỗi. */
export class ApiError extends Error {
  readonly status: number
  /** Phần giải thích của backend, `null` nếu không có hoặc không phải JSON. */
  readonly body: unknown

  constructor(path: string, status: number, body: unknown = null) {
    super(`${path} failed with HTTP ${status}`)
    this.status = status
    this.body = body
  }
}

export async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal })
  if (!response.ok) throw new ApiError(path, response.status)
  return (await response.json()) as T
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
  if (!response.ok) {
    throw new ApiError(path, response.status, await response.json().catch(() => null))
  }
  return response
}

export const post = (path: string, body?: URLSearchParams | object, signal?: AbortSignal) =>
  send('POST', path, body, signal)

export const put = (path: string, body: object, signal?: AbortSignal) =>
  send('PUT', path, body, signal)

export const del = (path: string, signal?: AbortSignal) => send('DELETE', path, undefined, signal)
