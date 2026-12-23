/** Hình chung cho sự kiện chưa có tranh riêng: các hàng ghế nhìn lên màn hình sáng. */
export function SeatRows() {
  return (
    <>
      <rect width="400" height="500" fill="#2b2e4a" />
      <path d="M60 70H340L372 230H28Z" fill="#f4f2f7" />
      <path d="M28 230H372L400 330H0Z" fill="#5c6194" />
      {[300, 356, 420].map((y, row) => {
        const width = 44 + row * 14
        return Array.from({ length: 9 }, (_, i) => (
          <rect
            key={`${row}/${i}`}
            x={200 + (i - 4.5) * (width + 6)}
            y={y}
            width={width}
            height="120"
            rx="12"
            fill={row === 2 && i === 4 ? '#35e0c8' : ['#8e2a40', '#a93049', '#c23349'][row]}
          />
        ))
      })}
    </>
  )
}
