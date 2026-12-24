import { useEffect } from 'react'
import { hasWebGL } from './hasWebGL'
import { loadScene } from './scene/loadScene'
import { loadViewMode } from './viewMode'

/** Đang tải khán phòng. Chữ báo chờ nằm ở `SiteLayout`, và đứng yên cho tới khi phòng 3D vẽ xong. */
export function RoomLoading() {
  // Tải phần vẽ 3D cùng lúc với dữ liệu, để khỏi chờ hai lượt.
  useEffect(() => {
    if (loadViewMode() === '3d' && hasWebGL()) loadScene().catch(() => {})
  }, [])
  return (
    <main className="venue is-loading" aria-busy="true">
      <p className="visually-hidden">Đang tải khán phòng…</p>
    </main>
  )
}
