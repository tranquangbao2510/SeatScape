/** Mặt biển lặng ở trên, một cái loa đang rung ở dưới. */
export function UnderWaves() {
  return (
    <>
      <defs>
        <linearGradient id="under-waves-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff5f7e" />
          <stop offset="1" stopColor="#ffb08a" />
        </linearGradient>
      </defs>
      <rect width="400" height="190" fill="url(#under-waves-sky)" />
      <path d="M200 40A74 74 0 0 1 274 114H126A74 74 0 0 1 200 40Z" fill="#fff0d9" />
      <path d="M0 114Q50 98 100 114T200 114 300 114 400 114V500H0Z" fill="#8a3fd6" />
      <path
        d="M0 114Q50 98 100 114T200 114 300 114 400 114V122Q350 106 300 122T200 122 100 122 0 122Z"
        fill="#ffd3e2"
      />
      <path d="M0 176Q60 146 130 172T260 168 400 178V500H0Z" fill="#6426b8" />
      <path d="M0 232Q80 196 160 226T310 218 400 236V500H0Z" fill="#451a92" />
      {[206, 178, 150].map((r, i) => (
        <circle
          key={r}
          cx="200"
          cy="352"
          r={r}
          fill="none"
          stroke={['#7b3fe0', '#b04df0', '#ff5f9e'][i]}
          strokeWidth={6 + i * 3}
        />
      ))}
      <circle cx="208" cy="362" r="122" fill="#1b0a45" />
      <circle cx="200" cy="352" r="122" fill="#2a1064" />
      <circle cx="200" cy="352" r="106" fill="#14072f" />
      <path d="M200 246A106 106 0 0 1 306 352H290A90 90 0 0 0 200 262Z" fill="#5a2bb0" />
      <circle cx="200" cy="352" r="80" fill="#3a1680" />
      <circle cx="200" cy="352" r="60" fill="#251055" />
      <circle cx="200" cy="352" r="36" fill="#ff5f7e" />
      <path d="M200 316A36 36 0 0 0 166 364 50 50 0 0 1 214 318Z" fill="#ffb08a" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const angle = (i * Math.PI) / 4 + 0.39
        return (
          <circle
            key={i}
            cx={200 + Math.cos(angle) * 114}
            cy={352 + Math.sin(angle) * 114}
            r="4"
            fill="#b69af0"
          />
        )
      })}
      <path d="M174 114L182 92L204 92L216 114Q196 122 174 114Z" fill="#33155f" />
      <path d="M194 92V58L218 88H194Z" fill="#fff0d9" stroke="#33155f" strokeWidth="2" />
    </>
  )
}
