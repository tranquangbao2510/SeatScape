import { useEffect } from 'react'
import { APP_NAME } from './config'

/** Tên hiện trên thẻ trình duyệt. */
export function usePageTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME
  }, [title])
}
