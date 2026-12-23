import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { Color, MathUtils, Matrix4, MeshStandardMaterial, type InstancedMesh } from 'three'
import { TAKEN_SEATS, type TakenStatus } from '../takenSeats'
import { bandOf } from '../seatView'
import type { Seat } from '../venueLayout'
import type { SeatModel } from './seatModel'

const SELECTED = new Color('#35e0c8')
const HOVERED = new Color('#ff8fa0')
/** Đang tô màu theo điểm thì hồng dễ lẫn với màu của một mức điểm. */
const HOVERED_SCORE = new Color('#ffffff')
/** Tay run hay ngón tay lăn nhẹ vẫn là bấm. Xa hơn số pixel này là đang kéo để xoay phòng. */
const MAX_CLICK_TRAVEL = 8

type Props = {
  seats: Seat[]
  model: SeatModel
  selectedSeats: Seat[]
  taken?: ReadonlyMap<number, TakenStatus>
  hoveredSeat: Seat | null
  showsScores: boolean
  interactive: boolean
  onHover: (seat: Seat | null) => void
  onToggle: (seat: Seat) => void
}

/** Vẽ mọi ghế bằng InstancedMesh: card đồ hoạ nhận hình một lần rồi lặp lại ở từng vị trí. */
export function Seats(props: Props) {
  const { model, selectedSeats, taken, hoveredSeat, showsScores } = props
  // Khán giả và camera thường ở phía sau nhìn tới, nên vẽ hàng sau cùng trước. Chỗ nào ghế gần đã
  // che thì card đồ hoạ bỏ qua ghế xa, khỏi tô rồi lại tô đè.
  const seats = useMemo(() => props.seats.toReversed(), [props.seats])
  const { interactive, onHover, onToggle } = props
  const canvas = useThree((three) => three.gl.domElement)
  /** Ghế dưới con trỏ lúc vừa nhấn xuống. Kéo đi thì bỏ, dù sau đó có kéo ngược về chỗ cũ. */
  const pressRef = useRef<{ seat: Seat; x: number; y: number } | null>(null)
  useEffect(() => {
    const forgetIfDragged = (event: PointerEvent) => {
      const press = pressRef.current
      if (!press) return
      const travel = Math.hypot(event.clientX - press.x, event.clientY - press.y)
      if (travel > MAX_CLICK_TRAVEL) pressRef.current = null
    }
    canvas.addEventListener('pointermove', forgetIfDragged)
    return () => canvas.removeEventListener('pointermove', forgetIfDragged)
  }, [canvas])

  const seatAt = (event: ThreeEvent<MouseEvent>) => {
    // Tia từ con trỏ xuyên qua nhiều ghế. Chỉ ghế gần mắt nhất được nhận.
    event.stopPropagation()
    return event.instanceId === undefined ? undefined : seats[event.instanceId]
  }
  const handlers = interactive && {
    onPointerMove: (event: ThreeEvent<PointerEvent>) => {
      const seat = seatAt(event)
      if (seat && event.buttons === 0) onHover(seat)
    },
    onPointerOut: () => onHover(null),
    onPointerDown: (event: ThreeEvent<PointerEvent>) => {
      const seat = seatAt(event)
      pressRef.current = seat ? { seat, x: event.clientX, y: event.clientY } : null
    },
    onClick: (event: ThreeEvent<MouseEvent>) => {
      const seat = seatAt(event)
      // Camera có thể đang bay, nên ghế lúc nhấn và lúc thả phải là một.
      if (seat && seat === pressRef.current?.seat) onToggle(seat)
      pressRef.current = null
    },
  }
  return (
    <group {...handlers}>
      {model.map((part, index) =>
        part.isFabric ? (
          <FabricPart
            key={index}
            seats={seats}
            part={part}
            selectedSeats={selectedSeats}
            taken={taken}
            hoveredSeat={hoveredSeat}
            showsScores={showsScores}
          />
        ) : (
          <SeatPart key={index} seats={seats} part={part} />
        ),
      )}
    </group>
  )
}

type Part = SeatModel[number]

/** Vẽ ghế trước sàn và tường, để không phải tô phần bị ghế che. */
const BEFORE_ROOM = -1

/** Ghế thứ i trong `seats` là bản sao thứ i của mesh. */
function usePlacedSeats(seats: Seat[], part: Part) {
  const meshRef = useRef<InstancedMesh>(null)
  const invalidate = useThree((three) => three.invalidate)

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const matrix = new Matrix4()
    seats.forEach((seat, i) => {
      matrix.makeRotationY(MathUtils.degToRad(seat.yaw)).setPosition(seat.x, seat.y, seat.z)
      mesh.setMatrixAt(i, matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    invalidate()
  }, [seats, part, invalidate])

  return meshRef
}

function SeatPart({ seats, part }: { seats: Seat[]; part: Part }) {
  const meshRef = usePlacedSeats(seats, part)
  return (
    <instancedMesh
      ref={meshRef}
      args={[part.geometry, part.material, seats.length]}
      renderOrder={BEFORE_ROOM}
    />
  )
}

type FabricProps = Pick<
  Props,
  'seats' | 'selectedSeats' | 'taken' | 'hoveredSeat' | 'showsScores'
> & {
  part: Part
}

/** Phần vải đổi màu theo trạng thái và điểm của từng ghế. */
function FabricPart({ seats, part, selectedSeats, taken, hoveredSeat, showsScores }: FabricProps) {
  const meshRef = usePlacedSeats(seats, part)
  const invalidate = useThree((three) => three.invalidate)
  // Màu của từng ghế được nhân với màu chất liệu, nên chất liệu phải trắng thì màu mới ra đúng.
  const material = useMemo(() => {
    const white = part.material.clone()
    if (white instanceof MeshStandardMaterial) white.color.set('white')
    return white
  }, [part])
  useEffect(() => () => material.dispose(), [material])

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const normal =
      part.material instanceof MeshStandardMaterial ? part.material.color : new Color('white')
    const selected = new Set(selectedSeats)
    const color = new Color()
    seats.forEach((seat, i) => {
      const status = taken?.get(seat.id)
      if (status) mesh.setColorAt(i, color.set(TAKEN_SEATS[status].color))
      else if (selected.has(seat)) mesh.setColorAt(i, SELECTED)
      else if (seat === hoveredSeat) mesh.setColorAt(i, showsScores ? HOVERED_SCORE : HOVERED)
      else mesh.setColorAt(i, showsScores ? color.set(bandOf(seat.view.score).color) : normal)
    })
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    invalidate()
  }, [meshRef, seats, part, material, selectedSeats, taken, hoveredSeat, showsScores, invalidate])

  return (
    <instancedMesh
      ref={meshRef}
      args={[part.geometry, material, seats.length]}
      renderOrder={BEFORE_ROOM}
    />
  )
}
