import { use } from 'react'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import seatUrl from './seat.glb?url'
import { blockSeat, toSeatModel, type SeatModel } from './seatModel'

// Tải một lần cho cả app. Hình ghế chỉ để nhìn, nên lỗi tải không được làm hỏng cả trang.
const seatModel: Promise<SeatModel> = new GLTFLoader()
  .loadAsync(seatUrl)
  .then((gltf) => toSeatModel(gltf.scene))
  .catch((error: unknown) => {
    console.error('Không tải được model ghế, dùng ghế khối thay thế.', error)
    return blockSeat
  })

/** Component gọi hàm này sẽ chờ ở `Suspense` gần nhất tới khi tải xong model. */
export function useSeatModel(): SeatModel {
  return use(seatModel)
}
