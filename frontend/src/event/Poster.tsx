import { artOf } from './posters/art'

/** Áp phích vẽ bằng SVG, để không phải dùng ảnh của ai. Tên sự kiện luôn nằm ở chữ bên cạnh. */
export function Poster({ title }: { title: string }) {
  const { Picture } = artOf(title)
  return (
    <svg
      className="poster"
      viewBox="0 0 400 500"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <Picture />
    </svg>
  )
}
