/** Trạm khí tượng trên đỉnh núi, mây ở dưới chân, một chuyến bay đi ngang. */
export function CloudStation() {
  return (
    <>
      <defs>
        <linearGradient id="cloud-station-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2c1c4e" />
          <stop offset="0.45" stopColor="#a23c62" />
          <stop offset="0.75" stopColor="#ff9361" />
        </linearGradient>
      </defs>
      <rect width="400" height="500" fill="url(#cloud-station-sky)" />
      {[
        [40, 60],
        [96, 28],
        [158, 84],
        [226, 40],
        [330, 62],
        [372, 24],
        [300, 120],
        [64, 138],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="2" fill="#ffe3c9" />
      ))}
      <circle cx="112" cy="300" r="78" fill="#ffd08a" />
      <circle cx="112" cy="300" r="56" fill="#ffe9bd" />
      <path d="M0 330Q60 296 120 322T250 312 400 338V500H0Z" fill="#f2787a" />
      <path d="M150 420L262 214L286 232L304 206L400 372V500H150Z" fill="#3a1c47" />
      <path d="M262 214L286 232L276 300L300 352L262 420L236 340L250 290Z" fill="#5a2c5e" />
      <path d="M262 214L286 232L280 252L262 240L248 250Z" fill="#ffe3c9" />
      <path d="M304 206L326 244L310 236L298 246L290 224Z" fill="#ffe3c9" />
      <g>
        <path d="M252 214V184H306V214Z" fill="#f7efe4" />
        <path d="M284 214V184H306V214Z" fill="#d7bfc0" />
        <path d="M246 186L258 170H300L312 186Z" fill="#c8323f" />
        <rect x="262" y="192" width="14" height="14" fill="#ffc65c" />
        <rect x="288" y="192" width="10" height="22" fill="#5a2c5e" />
        <path d="M322 210V92" stroke="#f7efe4" strokeWidth="4" />
        <path d="M322 100L306 206M322 100L338 214" stroke="#f7efe4" strokeWidth="2" fill="none" />
        <circle cx="322" cy="90" r="7" fill="#ff5a4d" />
        <circle cx="322" cy="90" r="15" fill="none" stroke="#ff5a4d" strokeWidth="2" />
        <circle cx="322" cy="90" r="25" fill="none" stroke="#ff5a4d" strokeWidth="1.5" />
        <path d="M262 170L254 148A20 20 0 0 1 286 150L268 170Z" fill="#f7efe4" />
        <path d="M254 148A20 20 0 0 1 286 150Z" fill="#d7bfc0" />
      </g>
      <path
        d="M18 214Q120 156 208 96"
        stroke="#ffe3c9"
        strokeWidth="3"
        strokeDasharray="2 12"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M204 100L244 72L250 78L232 100L244 116L236 118L220 108L206 116L212 104Z"
        fill="#fff6ea"
      />
      <path
        d="M0 388Q34 348 82 372Q116 336 164 368Q206 344 240 384Q292 356 326 390Q366 368 400 392V500H0Z"
        fill="#ffc3a1"
      />
      <path
        d="M0 432Q40 396 88 420Q136 384 190 418Q240 396 282 430Q332 402 400 436V500H0Z"
        fill="#ffe3cf"
      />
      <path d="M0 470Q60 440 118 462Q180 436 236 464Q300 444 400 472V500H0Z" fill="#fff6ee" />
    </>
  )
}
