import { useEffect, useMemo } from 'react'
import { AdditiveBlending, DoubleSide, Quaternion, Vector3 } from 'three'
import type { StageSize } from '../venueLayout'
import { createStageTexture } from './stageTexture'

const STAGE_COLOR = '#161722'
const EDGE_COLOR = '#6fe3ff'
const TRUSS_COLOR = '#2b2e3d'
const SCREEN_FRAME_COLOR = '#0b0c12'
const SPEAKER_BODY_COLOR = '#14151e'
const SPEAKER_GRILLE_COLOR = '#282c3c'
const SINGER_COLOR = '#edf2fa'
const MUSICIAN_COLOR = '#9aa6bf'

const TRUSS_THICKNESS = 0.22
const MAX_TRUSS_Y = 8.5
const SCREEN_FRAME = 0.14
const SINGER_HEIGHT = 1.7
const MUSICIAN_HEIGHT = 1.68

const DOWN = new Vector3(0, -1, 0)

const BEAM_SPECS = [
  { fromX: -0.36, toX: -0.24, toZ: 0.52, color: '#c084fc' },
  { fromX: -0.18, toX: -0.09, toZ: 0.44, color: '#38bdf8' },
  { fromX: 0, toX: 0, toZ: 0.2, color: '#fff1d6' },
  { fromX: 0.18, toX: 0.09, toZ: 0.44, color: '#38bdf8' },
  { fromX: 0.36, toX: 0.24, toZ: 0.52, color: '#c084fc' },
] as const

type PerformerProps = {
  position: [number, number, number]
  tall: number
  color: string
}

/** Hình nhân đơn giản để người xem ước lượng kích thước sân khấu. */
function Performer({ position, tall, color }: PerformerProps) {
  const headRadius = tall * 0.082
  const neckGap = tall * 0.024
  const bodyHeight = tall - headRadius * 2 - neckGap
  const bodyRadius = tall * 0.115
  const bodyLength = Math.max(0.1, bodyHeight - bodyRadius * 2)

  return (
    <group position={position}>
      <mesh position-y={bodyHeight / 2}>
        <capsuleGeometry args={[bodyRadius, bodyLength, 4, 12]} />
        <meshStandardMaterial color={color} roughness={0.65} />
      </mesh>
      <mesh position-y={tall - headRadius}>
        <sphereGeometry args={[headRadius, 12, 10]} />
        <meshStandardMaterial color={color} roughness={0.6} />
      </mesh>
    </group>
  )
}

/**
 * Sân khấu concert. Không đặt đèn thật ở đây: mỗi đèn làm card đồ hoạ tính thêm trên cả 2.000 ghế,
 * nên ánh sáng sân khấu chỉ là các luồng sáng vẽ sẵn.
 */
export function Stage({ stage }: { stage: StageSize }) {
  const { width, depth, height } = stage

  const trussY = Math.min(MAX_TRUSS_Y, height + Math.max(4.5, Math.min(6.2, width * 0.34)))
  const trussHalfX = width / 2 - TRUSS_THICKNESS / 2
  const trussFrontZ = -Math.min(1, depth * 0.1)
  const trussBackZ = -depth + Math.min(0.4, depth * 0.06)
  const trussDepth = trussFrontZ - trussBackZ
  const trussMidZ = (trussFrontZ + trussBackZ) / 2
  const postHeight = Math.max(0.5, trussY - height)

  const screenWidth = width * 0.72
  const screenBottom = height + 0.35
  const maxScreenHeight = Math.max(1.2, trussY - TRUSS_THICKNESS / 2 - 0.25 - screenBottom)
  const screenHeight = Math.min(maxScreenHeight, screenWidth * 0.44)
  const screenY = screenBottom + screenHeight / 2
  const screenZ = trussBackZ + 0.2

  const texture = useMemo(
    () => createStageTexture(screenWidth / screenHeight),
    [screenWidth, screenHeight],
  )
  useEffect(() => () => texture.dispose(), [texture])

  const singerZ = -Math.min(2, depth * 0.4)

  // ConeGeometry có đỉnh ở +Y và đáy ở -Y, xoay trục -Y theo hướng từ đèn xuống sàn.
  const beams = useMemo(() => {
    const originY = trussY - TRUSS_THICKNESS / 2
    const radius = Math.min(width * 0.095, 1.8)
    return BEAM_SPECS.map((spec) => {
      const origin = new Vector3(spec.fromX * width, originY, trussFrontZ)
      const targetZ = spec.fromX === 0 ? singerZ : -depth * spec.toZ
      const target = new Vector3(spec.toX * width, height, targetZ)
      const delta = target.clone().sub(origin)
      const length = delta.length()
      const direction = delta.clone().divideScalar(length)
      const position: [number, number, number] = [
        (origin.x + target.x) / 2,
        (origin.y + target.y) / 2,
        (origin.z + target.z) / 2,
      ]
      const quaternion = new Quaternion().setFromUnitVectors(DOWN, direction)
      return { position, quaternion, length, radius, color: spec.color }
    })
  }, [width, depth, height, trussY, trussFrontZ, singerZ])

  // Đặt loa ngoài mép sân khấu và lùi sau ca sĩ để không che ghế ngồi lệch.
  const speakerWidth = Math.min(1.1, Math.max(0.6, width * 0.055))
  const speakerDepth = Math.min(1, Math.max(0.55, depth * 0.08))
  const speakerHeight = Math.min(trussY - 0.8, height + Math.max(2.6, (trussY - height) * 0.55))
  const speakerX = width / 2 + speakerWidth / 2 + 0.45
  const speakerZ = -depth * 0.32
  const grilleZ = speakerZ + speakerDepth / 2 + 0.02

  return (
    <group>
      <mesh position={[0, height / 2, -depth / 2]}>
        <boxGeometry args={[width, height, depth]} />
        <meshStandardMaterial color={STAGE_COLOR} roughness={0.85} metalness={0.1} />
      </mesh>
      <mesh position={[0, height - 0.02, 0.02]}>
        <boxGeometry args={[width, 0.04, 0.04]} />
        <meshBasicMaterial color={EDGE_COLOR} toneMapped={false} />
      </mesh>

      <mesh position={[0, screenY, screenZ - 0.08]}>
        <boxGeometry
          args={[screenWidth + SCREEN_FRAME * 2, screenHeight + SCREEN_FRAME * 2, 0.14]}
        />
        <meshStandardMaterial color={SCREEN_FRAME_COLOR} roughness={0.9} />
      </mesh>
      <mesh position={[0, screenY, screenZ]}>
        <planeGeometry args={[screenWidth, screenHeight]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>

      {/* Chỉ chống cột khung đèn ở hai góc sau để thoáng tầm nhìn từ hai bên. */}
      <mesh position={[0, trussY, trussFrontZ]}>
        <boxGeometry args={[width, TRUSS_THICKNESS, TRUSS_THICKNESS]} />
        <meshStandardMaterial color={TRUSS_COLOR} roughness={0.45} metalness={0.6} />
      </mesh>
      <mesh position={[0, trussY, trussBackZ]}>
        <boxGeometry args={[width, TRUSS_THICKNESS, TRUSS_THICKNESS]} />
        <meshStandardMaterial color={TRUSS_COLOR} roughness={0.45} metalness={0.6} />
      </mesh>
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <mesh position={[side * trussHalfX, trussY, trussMidZ]}>
            <boxGeometry args={[TRUSS_THICKNESS, TRUSS_THICKNESS, trussDepth]} />
            <meshStandardMaterial color={TRUSS_COLOR} roughness={0.45} metalness={0.6} />
          </mesh>
          <mesh position={[side * trussHalfX, height + postHeight / 2, trussBackZ]}>
            <boxGeometry args={[TRUSS_THICKNESS, postHeight, TRUSS_THICKNESS]} />
            <meshStandardMaterial color={TRUSS_COLOR} roughness={0.45} metalness={0.6} />
          </mesh>
        </group>
      ))}

      {/* Bỏ qua raycast trên luồng sáng để không chắn thao tác chọn ghế. */}
      {beams.map((beam, index) => (
        <mesh
          key={index}
          position={beam.position}
          quaternion={beam.quaternion}
          raycast={() => null}
        >
          <coneGeometry args={[beam.radius, beam.length, 20, 1, true]} />
          <meshBasicMaterial
            color={beam.color}
            transparent
            opacity={0.12}
            blending={AdditiveBlending}
            depthWrite={false}
            side={DoubleSide}
            toneMapped={false}
          />
        </mesh>
      ))}

      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <mesh position={[side * speakerX, speakerHeight / 2, speakerZ]}>
            <boxGeometry args={[speakerWidth, speakerHeight, speakerDepth]} />
            <meshStandardMaterial color={SPEAKER_BODY_COLOR} roughness={0.85} />
          </mesh>
          <mesh position={[side * speakerX, speakerHeight / 2, grilleZ]}>
            <boxGeometry args={[speakerWidth * 0.86, speakerHeight * 0.88, 0.04]} />
            <meshStandardMaterial color={SPEAKER_GRILLE_COLOR} roughness={0.6} metalness={0.35} />
          </mesh>
        </group>
      ))}

      <Performer position={[0, height, singerZ]} tall={SINGER_HEIGHT} color={SINGER_COLOR} />
      <Performer
        position={[-width * 0.22, height, -depth * 0.48]}
        tall={MUSICIAN_HEIGHT}
        color={MUSICIAN_COLOR}
      />
      <Performer
        position={[0, height, -depth * 0.62]}
        tall={MUSICIAN_HEIGHT}
        color={MUSICIAN_COLOR}
      />
      <Performer
        position={[width * 0.22, height, -depth * 0.48]}
        tall={MUSICIAN_HEIGHT}
        color={MUSICIAN_COLOR}
      />
    </group>
  )
}
