import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { MathUtils, Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three'
import type { ArcTier } from '../venueLayout'
import { arcBlock } from './arcGeometry'
import { BACK_WALKWAY } from './roomSize'
import { CARPET, EDGE_SIZE, STEP_DEPTH, STEP_EDGE, STEP_LIGHT } from './roomStyle'

/** Chênh cao hơn mức này là tường ngăn giữa hai tầng, không phải bậc để bước lên. */
const MAX_STEP = 0.7
const UP = new Vector3(0, 1, 0)

type Range = [from: number, to: number]
type Box = { angle: number; radius: number; y: number; size: [number, number, number] }

function ArcBlock(props: { radius: Range; y: Range; halfSweep: number; color: string }) {
  const { color, halfSweep } = props
  const [inner, outer] = props.radius
  const [bottom, top] = props.y
  const geometry = useMemo(
    () => arcBlock([inner, outer], [bottom, top], halfSweep),
    [inner, outer, bottom, top, halfSweep],
  )
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color={color} roughness={0.95} />
    </mesh>
  )
}

/** Nhiều khối hộp cùng màu đặt quanh sân khấu, gộp lại để card đồ hoạ chỉ vẽ một lần. */
function Boxes({ boxes, color, glows }: { boxes: Box[]; color: string; glows?: boolean }) {
  const meshRef = useRef<InstancedMesh>(null)
  const invalidate = useThree((three) => three.invalidate)
  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const matrix = new Matrix4()
    boxes.forEach(({ angle, radius, y, size }, i) => {
      matrix.compose(
        new Vector3(radius * Math.sin(angle), y, radius * Math.cos(angle)),
        new Quaternion().setFromAxisAngle(UP, angle),
        new Vector3(...size),
      )
      mesh.setMatrixAt(i, matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    invalidate()
  }, [boxes, invalidate])
  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, boxes.length]}>
      <boxGeometry />
      {glows ? <meshBasicMaterial color={color} /> : <meshStandardMaterial color={color} />}
    </instancedMesh>
  )
}

/** Bậc thang phụ và đèn ở mỗi lối đi, giống bậc thẳng của rạp phim. */
function aisleBoxes(tiers: ArcTier[]) {
  const steps: Box[] = []
  const lights: Box[] = []
  tiers.forEach((tier, i) => {
    const below = tiers[i - 1]?.y ?? 0
    const rise = tier.y - below
    if (rise <= 0 || rise > MAX_STEP) return
    const width = tier.aisleWidth / 2
    const front = tier.innerRadius - STEP_DEPTH
    for (const degrees of tier.aisles) {
      const angle = MathUtils.degToRad(degrees)
      steps.push({
        angle,
        radius: tier.innerRadius - STEP_DEPTH / 2,
        y: below + rise / 4,
        size: [width, rise / 2, STEP_DEPTH],
      })
      lights.push({ angle, radius: front, y: below + rise / 2, size: [width, 0.02, 0.02] })
      lights.push({ angle, radius: tier.innerRadius, y: tier.y, size: [width, 0.02, 0.02] })
    }
  })
  return { steps, lights }
}

/** Khán đài cong, các bậc xếp từ trong ra ngoài. */
export function ArcTiers({ tiers }: { tiers: ArcTier[] }) {
  const { steps, lights } = useMemo(() => aisleBoxes(tiers), [tiers])
  return (
    <>
      {tiers.map((tier, i) => {
        if (tier.y === 0) return null
        const halfSweep = MathUtils.degToRad(tier.halfSweep)
        const walkway = i === tiers.length - 1 ? BACK_WALKWAY : 0
        return (
          <group key={`${tier.section} ${tier.row}`}>
            <ArcBlock
              radius={[tier.innerRadius, tier.outerRadius + walkway]}
              y={[0, tier.y]}
              halfSweep={halfSweep}
              color={CARPET}
            />
            {/* Nẹp sáng màu ở mép bậc, không có nó thì nhìn từ trên xuống các bậc dính vào nhau. */}
            <ArcBlock
              radius={[tier.innerRadius - 0.005, tier.innerRadius + EDGE_SIZE]}
              y={[tier.y - EDGE_SIZE, tier.y + 0.005]}
              halfSweep={halfSweep - 0.0005}
              color={STEP_EDGE}
            />
          </group>
        )
      })}
      <Boxes boxes={steps} color={CARPET} />
      <Boxes boxes={lights} color={STEP_LIGHT} glows />
    </>
  )
}
