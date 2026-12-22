import { useEffect, useMemo } from 'react'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'
import type { Focus } from '../venueLayout'
import { createScreenTexture } from './screenTexture'

// RectAreaLight cần bảng tra này, thiếu thì đèn không sáng.
RectAreaLightUniformsLib.init()

const FRAME = 0.12

export function Screen({ focus }: { focus: Focus }) {
  const { width, height } = focus
  const texture = useMemo(() => createScreenTexture(width / height), [width, height])
  useEffect(() => () => texture.dispose(), [texture])

  return (
    <group position={[focus.x, focus.y, focus.z]}>
      <mesh position-z={-0.06}>
        <boxGeometry args={[width + FRAME * 2, height + FRAME * 2, 0.1]} />
        <meshStandardMaterial color="#08080c" roughness={0.9} />
      </mesh>
      <mesh>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      {/* Ánh sáng màn hình hắt xuống ghế. Đèn chiếu về Z âm nên phải xoay lại phía khán giả. */}
      <rectAreaLight
        args={['#ffb9a0', 2.2, width, height]}
        position-z={0.05}
        rotation-y={Math.PI}
      />
    </group>
  )
}
