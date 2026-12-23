import { useCallback, useEffect, useState } from 'react'

export type Loaded<T> =
  { kind: 'loading' } | { kind: 'loaded'; value: T } | { kind: 'failed'; error: unknown }

const LOADING = { kind: 'loading' } as const

/**
 * Gọi `load(key)` khi trang mở ra và mỗi khi `key` đổi. `load` phải là hàm cố định, khai ở ngoài
 * component, không thì sẽ gọi lại mãi.
 */
export function useLoaded<K, T>(
  load: (key: K, signal: AbortSignal) => Promise<T>,
  key: K,
): [Loaded<T>, () => void] {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ key: K; attempt: number; state: Loaded<T> } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const finish = (state: Loaded<T>) => {
      if (!controller.signal.aborted) setResult({ key, attempt, state })
    }
    load(key, controller.signal).then(
      (value) => finish({ kind: 'loaded', value }),
      (error: unknown) => finish({ kind: 'failed', error }),
    )
    return () => controller.abort()
  }, [load, key, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  // Kết quả của lần hỏi trước thì không dùng, kẻo hiện nhầm sự kiện vừa rời đi.
  const isCurrent = result !== null && result.key === key && result.attempt === attempt
  return [isCurrent ? result.state : LOADING, retry]
}
