/** Máy đang bật "giảm chuyển động". Hỏi lại mỗi lần, vì đổi được cả khi app đang mở. */
export const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
