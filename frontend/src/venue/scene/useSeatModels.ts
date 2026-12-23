import { use } from 'react'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { SeatType, VenueLayout } from '../venueLayout'
import { blockSeat, toSeatModel, type SeatModel } from './seatModel'
import arenaUrl from './seats/arena.glb?url'
import foldingUrl from './seats/folding.glb?url'
import rockerUrl from './seats/rocker.glb?url'

const FILES: Record<SeatType, string> = {
  ROCKER: rockerUrl,
  ARENA: arenaUrl,
  FOLDING: foldingUrl,
}

export type SeatModels = ReadonlyMap<SeatType, SeatModel>

/** Hình ghế chỉ để nhìn, nên lỗi tải không được làm hỏng cả trang. */
const load = (type: SeatType): Promise<SeatModel> =>
  new GLTFLoader()
    .loadAsync(FILES[type])
    .then((gltf) => toSeatModel(gltf.scene))
    .catch((error: unknown) => {
      console.error(`Không tải được model ghế ${type}, dùng ghế khối thay thế.`, error)
      return blockSeat
    })

const models = new Map<SeatType, Promise<SeatModel>>()
const collections = new Map<string, Promise<SeatModels>>()

/**
 * Các mẫu ghế mà phòng dùng tới, mỗi mẫu chỉ tải một lần cho cả app. Component gọi hàm này sẽ chờ ở
 * `Suspense` gần nhất tới khi tải xong.
 */
export function useSeatModels(sections: VenueLayout['sections']): SeatModels {
  const types = [...new Set(sections.map((section) => section.seatType))].sort()
  const key = types.join()
  let collection = collections.get(key)
  if (!collection) {
    collection = Promise.all(
      types.map(async (type) => {
        const model = models.get(type) ?? load(type)
        models.set(type, model)
        return [type, await model] as const
      }),
    ).then((entries) => new Map(entries))
    collections.set(key, collection)
  }
  return use(collection)
}
