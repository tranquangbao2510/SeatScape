import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { Color, type Vector3 } from 'three'
import { SELECTED_SEAT, TAKEN_SEATS, type TakenStatus } from '../takenSeats'
import type { Seat, VenueLayout } from '../venueLayout'
import { SeatField } from './seatField'
import type { SeatModels } from './useSeatModels'

const SELECTED = new Color(SELECTED_SEAT.color)
const HOVERED = new Color('#ff8fa0')
/** Đang tô màu theo điểm hay theo giá thì hồng dễ lẫn với màu của một mức. */
const HOVERED_TINTED = new Color('#ffffff')
/** Khung so sánh chỉ cao chừng nửa cảnh vẽ kín trang. */
const COMPARED_SHRINK = 2
/** Tay run hay ngón tay lăn nhẹ vẫn là bấm. Xa hơn số pixel này là đang kéo để xoay phòng. */
const MAX_CLICK_TRAVEL = 8

type Props = {
  layout: VenueLayout
  models: SeatModels
  selectedSeats: Seat[]
  taken?: ReadonlyMap<number, TakenStatus>
  hoveredSeat: Seat | null
  /** Tô màu ghế theo giá hay theo điểm. Bỏ trống thì ghế có màu vải. */
  tintOf?: (seat: Seat) => string | undefined
  /** Hai chỗ mắt đang đứng khi so sánh hai ghế. Bỏ trống thì theo camera đang vẽ. */
  eyes?: readonly Vector3[]
  interactive: boolean
  onHover: (seat: Seat | null) => void
  onToggle: (seat: Seat) => void
}

export function Seats(props: Props) {
  const { layout, models, selectedSeats, taken, hoveredSeat, tintOf, eyes } = props
  const fields = useMemo(
    () =>
      [...models].map(([seatType, model]) => {
        const sections = new Set(
          layout.sections.filter((it) => it.seatType === seatType).map((it) => it.code),
        )
        // Khán giả và camera thường ở phía sau nhìn tới, nên vẽ hàng sau cùng trước. Chỗ nào ghế
        // gần đã che thì card đồ hoạ bỏ qua ghế xa, khỏi tô rồi lại tô đè.
        const seats = layout.seats.filter((seat) => sections.has(seat.section)).reverse()
        return new SeatField(seats, model)
      }),
    [layout, models],
  )
  const getThree = useThree((three) => three.get)
  useEffect(() => {
    const { scene, invalidate } = getThree()
    if (eyes) {
      // Hai chỗ ngồi cố định, nên chọn hình một lần là đủ cho mọi khung hình.
      fields.forEach((field) => field.update(eyes, COMPARED_SHRINK))
      invalidate()
      return
    }
    // Chạy ngay trước khi vẽ, sau khi camera đã dời xong, nên khung hình nào cũng đúng mức chi tiết.
    scene.onBeforeRender = (_renderer, _scene, camera) => {
      fields.forEach((field) => field.update([camera.position]))
    }
    invalidate()
    return () => {
      scene.onBeforeRender = () => {}
    }
  }, [fields, eyes, getThree])
  useEffect(() => () => fields.forEach((field) => field.dispose()), [fields])

  useLayoutEffect(() => {
    const selected = new Set(selectedSeats)
    const color = new Color()
    for (const field of fields) {
      field.setColors((seat) => {
        const status = taken?.get(seat.id)
        if (status) return color.set(TAKEN_SEATS[status].color)
        if (selected.has(seat)) return SELECTED
        if (seat === hoveredSeat) return tintOf ? HOVERED_TINTED : HOVERED
        const tint = tintOf?.(seat)
        return tint ? color.set(tint) : field.fabricColor
      })
    }
    getThree().invalidate()
  }, [fields, selectedSeats, taken, hoveredSeat, tintOf, getThree])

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
    // Chạy trước onPointerDown ở dưới. Nhấn ra ngoài ghế, hay chạm thêm ngón thứ hai để phóng to, thì
    // không được nhớ ghế của lần nhấn trước nữa.
    const forget = () => (pressRef.current = null)
    canvas.addEventListener('pointermove', forgetIfDragged)
    canvas.addEventListener('pointerdown', forget)
    canvas.addEventListener('pointercancel', forget)
    return () => {
      canvas.removeEventListener('pointermove', forgetIfDragged)
      canvas.removeEventListener('pointerdown', forget)
      canvas.removeEventListener('pointercancel', forget)
    }
  }, [canvas])

  const seatAt = (event: ThreeEvent<PointerEvent>) => {
    // Tia từ con trỏ xuyên qua nhiều ghế. Chỉ ghế gần mắt nhất được nhận.
    event.stopPropagation()
    const field = fields.find((it) => it.hitMesh === event.object)
    return event.instanceId === undefined ? undefined : field?.seats[event.instanceId]
  }
  const handlers = interactive && {
    onPointerMove: (event: ThreeEvent<PointerEvent>) => {
      const seat = seatAt(event)
      if (seat && event.buttons === 0) onHover(seat)
    },
    onPointerOut: () => onHover(null),
    onPointerDown: (event: ThreeEvent<PointerEvent>) => {
      const seat = seatAt(event)
      const { button, isPrimary, clientX: x, clientY: y } = event.nativeEvent
      pressRef.current = seat && button === 0 && isPrimary ? { seat, x, y } : null
    },
    // Không dùng onClick: toạ độ của click bị trình duyệt làm tròn. Windows phóng màn hình 125% thì
    // con trỏ hay nằm ở toạ độ lẻ, bấm sát mép ghế sẽ thành bấm ra ngoài ghế.
    onPointerUp: (event: ThreeEvent<PointerEvent>) => {
      const seat = seatAt(event)
      // Camera có thể đang bay, nên ghế lúc nhấn và lúc thả phải là một.
      const { button, isPrimary } = event.nativeEvent
      if (seat && button === 0 && isPrimary && seat === pressRef.current?.seat) onToggle(seat)
      pressRef.current = null
    },
  }
  return (
    <>
      {fields.map((field, index) => (
        <group key={index}>
          <primitive object={field.group} />
          <primitive object={field.hitMesh} {...handlers} />
        </group>
      ))}
    </>
  )
}
