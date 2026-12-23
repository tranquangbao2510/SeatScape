/** Góc vàng: hai số liền nhau cũng ra hai màu khác hẳn. */
const GOLDEN_ANGLE = 137.5

/** Áp phích vẽ bằng màu, để không phải dùng ảnh của ai. Mỗi sự kiện một màu cố định. */
export function Poster({ eventId, title }: { eventId: number; title: string }) {
  const hue = (eventId * GOLDEN_ANGLE) % 360
  return (
    <div
      className="poster"
      aria-hidden="true"
      style={{
        // Lớp tối ở dưới để chữ đọc được trên mọi màu.
        backgroundImage: `linear-gradient(to top, rgb(13 14 22 / 70%), transparent 65%),
          radial-gradient(circle at 75% 20%, hsl(${hue + 40} 80% 62%) 0 9%, transparent 10%),
          linear-gradient(160deg, hsl(${hue} 60% 22%), hsl(${hue + 60} 55% 38%))`,
      }}
    >
      {title}
    </div>
  )
}
