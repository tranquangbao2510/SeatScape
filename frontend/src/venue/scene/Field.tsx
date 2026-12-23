import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { CanvasTexture, Matrix4, SRGBColorSpace, Vector3, type InstancedMesh } from 'three'
import type { RoomSize } from './roomSize'
import { SKY } from './roomStyle'

const GRASS = '#3a5a3f'
const POLE_HEIGHT = 5
const POLE_COLOR = '#3a3f52'
const POLE_SPACING = 9
/** Hàng cột đèn đứng ngoài khu ghế chừng này mét, để không chắn lối đi. */
const POLE_MARGIN = 2.5

/** Bãi cỏ tối dần ra xa rồi lẫn vào màu trời, nên không thấy mép. */
function createGrassTexture(): CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  const fade = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  fade.addColorStop(0, GRASS)
  fade.addColorStop(0.45, GRASS)
  fade.addColorStop(1, SKY)
  context.fillStyle = fade
  context.fillRect(0, 0, size, size)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

/** Chân các cột đèn: dọc hai bên và phía sau khu khán giả, chừa phía sân khấu. */
function polePositions({ halfWidth, backZ }: RoomSize): [x: number, z: number][] {
  const x = halfWidth + POLE_MARGIN
  const z = backZ + POLE_MARGIN
  const alongSide = Math.max(1, Math.round(z / POLE_SPACING))
  const alongBack = Math.max(1, Math.round((x * 2) / POLE_SPACING))
  return [
    ...Array.from({ length: alongSide }, (_, i) => (z * i) / alongSide).flatMap(
      (at): [number, number][] => [
        [-x, at],
        [x, at],
      ],
    ),
    ...Array.from({ length: alongBack + 1 }, (_, i): [number, number] => [
      -x + (x * 2 * i) / alongBack,
      z,
    ]),
  ]
}

/** Sân ngoài trời: bãi cỏ và hàng cột đèn. Đèn chỉ là khối sáng màu, không phải đèn thật. */
export function Field({ room }: { room: RoomSize }) {
  const texture = useMemo(() => createGrassTexture(), [])
  useEffect(() => () => texture.dispose(), [texture])
  const poles = useMemo(() => polePositions(room), [room])
  const polesRef = useRef<InstancedMesh>(null)
  const lampsRef = useRef<InstancedMesh>(null)
  const invalidate = useThree((three) => three.invalidate)
  useLayoutEffect(() => {
    const at = new Vector3()
    const matrix = new Matrix4()
    for (const [mesh, y] of [
      [polesRef.current, POLE_HEIGHT / 2],
      [lampsRef.current, POLE_HEIGHT],
    ] as const) {
      if (!mesh) continue
      poles.forEach(([x, z], i) => mesh.setMatrixAt(i, matrix.setPosition(at.set(x, y, z))))
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    }
    invalidate()
  }, [poles, invalidate])

  const middleZ = (room.frontZ + room.backZ) / 2
  const radius = Math.hypot(room.halfWidth, room.backZ - middleZ) * 2.6
  return (
    <>
      <mesh position={[0, 0, middleZ]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[radius, 64]} />
        {/* Không tính ánh sáng, để mép bãi cỏ ra đúng màu trời. */}
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <instancedMesh
        key={`p${poles.length}`}
        ref={polesRef}
        args={[undefined, undefined, poles.length]}
      >
        <cylinderGeometry args={[0.05, 0.07, POLE_HEIGHT, 6]} />
        <meshStandardMaterial color={POLE_COLOR} roughness={0.7} />
      </instancedMesh>
      <instancedMesh
        key={`l${poles.length}`}
        ref={lampsRef}
        args={[undefined, undefined, poles.length]}
      >
        <sphereGeometry args={[0.2, 10, 8]} />
        <meshBasicMaterial color="#ffd9a0" toneMapped={false} />
      </instancedMesh>
    </>
  )
}
