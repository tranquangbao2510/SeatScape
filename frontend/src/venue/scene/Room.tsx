import type { ThreeEvent } from '@react-three/fiber'
import { BackSide } from 'three'
import type { StraightTier, VenueLayout } from '../venueLayout'
import { ArcTiers } from './ArcTiers'
import { Field } from './Field'
import { CARPET, EDGE_SIZE, STEP_DEPTH, STEP_EDGE, STEP_LIGHT } from './roomStyle'
import { Screen } from './Screen'
import { Stage } from './Stage'
import type { RoomSize } from './roomSize'

// Nẹp hụt vào một chút để không trùng mặt với bậc, nếu trùng thì hình bị nhấp nháy.
const EDGE_INSET = 0.004
const WALL_LIGHT_SPACING = 3

type Range = [from: number, to: number]

/** Khối hộp đặc nằm giữa các cặp toạ độ cho trước. */
function Block({ x, y, z, color }: { x: Range; y: Range; z: Range; color: string }) {
  return (
    <mesh position={[(x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2]}>
      <boxGeometry args={[x[1] - x[0], y[1] - y[0], z[1] - z[0]]} />
      <meshStandardMaterial color={color} roughness={0.95} />
    </mesh>
  )
}

/** Vạch đèn mảnh, tự phát sáng. */
function LightStrip({ x, y, z }: { x: Range; y: number; z: number }) {
  return (
    <mesh position={[(x[0] + x[1]) / 2, y, z]}>
      <boxGeometry args={[x[1] - x[0], 0.02, 0.02]} />
      <meshBasicMaterial color={STEP_LIGHT} />
    </mesh>
  )
}

/** Một bậc sàn. Nếu cao hơn bậc trước thì có nẹp mép, và bậc thang phụ có đèn ở mỗi lối đi. */
function RaisedTier({ tier, below, x }: { tier: StraightTier; below: number; x: Range }) {
  const isStep = tier.y > below
  const halfway = (below + tier.y) / 2
  return (
    <>
      <Block x={x} y={[0, tier.y]} z={[tier.frontZ, tier.backZ]} color={CARPET} />
      {/* Nẹp sáng màu ở mép bậc, không có nó thì nhìn từ trên xuống các bậc dính vào nhau. */}
      {isStep && (
        <Block
          x={[x[0] + EDGE_INSET, x[1] - EDGE_INSET]}
          y={[tier.y - EDGE_SIZE, tier.y + 0.005]}
          z={[tier.frontZ - 0.005, tier.frontZ + EDGE_SIZE]}
          color={STEP_EDGE}
        />
      )}
      {isStep &&
        tier.aisles.map((aisle) => {
          const x: Range = [aisle.x - aisle.width / 4, aisle.x + aisle.width / 4]
          return (
            <group key={aisle.x}>
              <Block
                x={x}
                y={[below, halfway]}
                z={[tier.frontZ - STEP_DEPTH, tier.frontZ]}
                color={CARPET}
              />
              <LightStrip x={x} y={halfway} z={tier.frontZ - STEP_DEPTH} />
              <LightStrip x={x} y={tier.y} z={tier.frontZ} />
            </group>
          )
        })}
    </>
  )
}

function WallLights({ room }: { room: RoomSize }) {
  const count = Math.floor((room.backZ - room.frontZ) / WALL_LIGHT_SPACING)
  const positions = Array.from({ length: count }, (_, i) => (i + 0.7) * WALL_LIGHT_SPACING)
  const height = room.height * 0.4
  // Tấm phẳng chỉ thấy được từ trong phòng, nên nhìn từ ngoài vào thì không che ghế.
  return [-1, 1].map((side) =>
    positions.map((z) => (
      <mesh
        key={`${side} ${z}`}
        position={[side * (room.halfWidth - 0.02), room.height * 0.6, room.frontZ + z]}
        rotation-y={(-side * Math.PI) / 2}
      >
        <planeGeometry args={[0.08, height]} />
        <meshBasicMaterial color="#c98f5e" />
      </mesh>
    )),
  )
}

/** Sàn, bậc, màn hình và sân khấu chắn cú bấm, để không chọn trúng ghế bị khuất phía sau. */
const block = (event: ThreeEvent<MouseEvent>) => event.stopPropagation()

export function Room({ layout, room }: { layout: VenueLayout; room: RoomSize }) {
  const tiers = layout.tiers.filter((tier) => tier.shape === 'STRAIGHT')
  const arcTiers = layout.tiers.filter((tier) => tier.shape === 'ARC')
  const lastTier = tiers.at(-1)
  const wallToWall: Range = [-room.halfWidth, room.halfWidth]
  return (
    <group onPointerMove={block} onPointerDown={block} onPointerUp={block}>
      {layout.outdoor ? (
        <Field room={room} />
      ) : (
        <mesh position={[0, room.height / 2, (room.frontZ + room.backZ) / 2]}>
          <boxGeometry args={[room.halfWidth * 2, room.height, room.backZ - room.frontZ]} />
          {/* Chỉ vẽ mặt trong của vỏ phòng: đứng ngoài vẫn nhìn xuyên vào được. */}
          <meshStandardMaterial color="#3f4260" roughness={0.95} side={BackSide} />
        </mesh>
      )}
      {tiers.map((tier, i) => {
        const previous = tiers[i - 1]
        const below = previous?.section === tier.section ? previous.y : 0
        if (tier.y === 0) return null
        return (
          <RaisedTier
            key={`${tier.section} ${tier.row}`}
            tier={tier}
            below={below}
            // Trong nhà thì bậc trải tới tường. Ngoài trời là giàn dựng vừa đủ cho khu ghế.
            x={layout.outdoor ? [tier.leftX, tier.rightX] : wallToWall}
          />
        )
      })}
      {!layout.outdoor && lastTier && lastTier.y > 0 && (
        <Block x={wallToWall} y={[0, lastTier.y]} z={[lastTier.backZ, room.backZ]} color={CARPET} />
      )}
      {arcTiers.length > 0 && <ArcTiers tiers={arcTiers} />}
      {!layout.outdoor && <WallLights room={room} />}
      {layout.stage ? <Stage stage={layout.stage} /> : <Screen focus={layout.focus} />}
    </group>
  )
}
