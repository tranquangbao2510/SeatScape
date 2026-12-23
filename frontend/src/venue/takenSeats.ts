/** Ghế không chọn được: có người giữ, hoặc đã bán. */
export type TakenStatus = 'HELD' | 'SOLD'

/**
 * Dùng chung cho cảnh 3D, sơ đồ và chú thích, để cùng một màu luôn là cùng một nghĩa. Màu tối hẳn so
 * với ghế trống, để không phân biệt được sắc màu vẫn thấy khác.
 */
export const TAKEN_SEATS: Record<TakenStatus, { label: string; color: string; mark: string }> = {
  // Đồng hồ cát.
  HELD: {
    label: 'đang có người giữ',
    color: '#4a4433',
    mark: 'M-0.1 -0.14 H0.1 L-0.1 0.14 H0.1 Z',
  },
  // Dấu nhân.
  SOLD: {
    label: 'đã bán',
    color: '#2a2c38',
    mark: 'M-0.11 -0.11 L0.11 0.11 M0.11 -0.11 L-0.11 0.11',
  },
}

/** Ghế mình đang chọn, có dấu tích. */
export const SELECTED_SEAT = {
  label: 'bạn chọn',
  color: '#35e0c8',
  mark: 'M-0.14 0.01 L-0.04 0.12 L0.15 -0.12',
}
