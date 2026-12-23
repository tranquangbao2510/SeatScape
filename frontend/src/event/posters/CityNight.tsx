const BUILDINGS = [
  { x: -10, top: 150, width: 92, color: '#2d3c86', columns: 4 },
  { x: 86, top: 88, width: 74, color: '#34489c', columns: 3 },
  { x: 250, top: 120, width: 70, color: '#34489c', columns: 3 },
  { x: 322, top: 62, width: 96, color: '#2d3c86', columns: 4 },
  { x: 40, top: 232, width: 96, color: '#1d2863', columns: 4 },
  { x: 272, top: 220, width: 104, color: '#1d2863', columns: 4 },
]

/** Phố đêm, vài ô cửa còn sáng, một người đi dưới ngọn đèn vàng. */
export function CityNight() {
  return (
    <>
      <defs>
        <linearGradient id="city-night-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#141b4d" />
          <stop offset="1" stopColor="#5a4fa8" />
        </linearGradient>
      </defs>
      <rect width="400" height="500" fill="url(#city-night-sky)" />
      {BUILDINGS.map(({ x, top, width, color, columns }, b) => (
        <g key={b}>
          <rect x={x} y={top} width={width} height={400 - top} fill={color} />
          <rect x={x} y={top} width={width} height="6" fill="#6f7fd6" />
          {Array.from({ length: columns * Math.floor((380 - top) / 26) }, (_, i) => {
            const step = (width - 12) / columns
            // Dãy số cố định nhưng trông như ngẫu nhiên, để cửa sáng cửa tối.
            const isLit = (i * 7 + b * 5 + (i % 3) * 4) % 5 < 2
            return (
              <rect
                key={i}
                x={x + 9 + (i % columns) * step}
                y={top + 18 + Math.floor(i / columns) * 26}
                width={step - 7}
                height="15"
                fill={isLit ? '#ffcf5e' : '#141b4d'}
              />
            )
          })}
        </g>
      ))}
      <path d="M0 396H400V500H0Z" fill="#10153c" />
      <path d="M214 176L96 432H332Z" fill="#ffcf5e" opacity="0.34" />
      <path d="M214 176L150 432H278Z" fill="#ffe9a8" opacity="0.4" />
      <ellipse cx="214" cy="434" rx="120" ry="20" fill="#ffcf5e" />
      <ellipse cx="214" cy="434" rx="70" ry="11" fill="#fff0b8" />
      <path d="M176 440V158Q176 138 196 138H214" stroke="#0a0d29" strokeWidth="8" fill="none" />
      <path d="M192 164Q214 136 236 164Z" fill="#0a0d29" />
      <ellipse cx="214" cy="167" rx="18" ry="7" fill="#fff7d6" />
      <g fill="#0a0d29">
        <circle cx="234" cy="334" r="12" />
        <path d="M216 332H252L246 324H222Z" />
        <path d="M220 350Q234 342 248 350L256 402H246L250 436H238L234 406L228 436H216L222 400H212Z" />
        <path d="M250 366Q276 372 272 392Q264 402 262 388Q262 380 246 378Z" fill="#d8683c" />
        <path d="M238 440L330 474L316 480L226 442Z" opacity="0.6" />
      </g>
      <path
        d="M40 470H110M150 484H250M290 470H372"
        stroke="#5a4fa8"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </>
  )
}
