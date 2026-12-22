import { useLayoutEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import { Matrix4, type InstancedMesh } from 'three'
import type { Seat } from '../venueLayout'
import type { SeatModel } from './seatModel'

/** Vẽ mọi ghế bằng InstancedMesh: card đồ hoạ nhận hình một lần rồi lặp lại ở từng vị trí. */
export function Seats({ seats, model }: { seats: Seat[]; model: SeatModel }) {
  return model.map((part, index) => <SeatPart key={index} seats={seats} part={part} />)
}

/** Ghế thứ i trong `seats` là bản sao thứ i của mesh. */
function SeatPart({ seats, part }: { seats: Seat[]; part: SeatModel[number] }) {
  const meshRef = useRef<InstancedMesh>(null)
  const invalidate = useThree((three) => three.invalidate)

  useLayoutEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const matrix = new Matrix4()
    seats.forEach((seat, i) => {
      mesh.setMatrixAt(i, matrix.makeTranslation(seat.x, seat.y, seat.z))
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
    invalidate()
  }, [seats, part, invalidate])

  return <instancedMesh ref={meshRef} args={[part.geometry, part.material, seats.length]} />
}
