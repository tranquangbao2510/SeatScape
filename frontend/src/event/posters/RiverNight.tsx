/** Đêm bên sông: trăng, dây đèn, hàng dừa và chiếc xuồng. */
export function RiverNight() {
  const bulbs = [28, 72, 118, 166, 214, 262, 308, 352]
  return (
    <>
      <defs>
        <linearGradient id="river-night-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b2b45" />
          <stop offset="1" stopColor="#2f8d8b" />
        </linearGradient>
        <linearGradient id="river-night-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a7f86" />
          <stop offset="1" stopColor="#0c3247" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="url(#river-night-sky)" />
      <circle cx="264" cy="196" r="82" fill="#ffd9a0" />
      <path d="M264 114A82 82 0 0 1 264 278 98 98 0 0 0 264 114Z" fill="#ffbe78" />
      <path d="M0 268Q60 246 128 260T260 254 400 262V304H0Z" fill="#12505c" />
      <rect y="292" width="400" height="208" fill="url(#river-night-water)" />
      {[
        [196, 306, 136],
        [214, 324, 104],
        [186, 344, 128],
        [226, 364, 78],
        [204, 386, 98],
        [236, 408, 50],
      ].map(([x, y, width]) => (
        <rect key={y} x={x} y={y} width={width} height="8" rx="4" fill="#ffd9a0" />
      ))}
      <g fill="#0a2a35">
        <path d="M58 300Q74 210 52 118L62 116Q92 208 78 300Z" />
        <path d="M56 118Q20 92 0 112Q22 104 44 126Q14 122 -4 150Q26 134 52 130Q34 150 36 178Q50 146 62 130Q76 150 98 160Q88 132 68 124Q98 118 118 134Q102 98 66 112Q78 82 60 64Q60 92 56 118Z" />
      </g>
      <path d="M96 392Q188 424 292 388Q276 426 238 430H142Q110 424 96 392Z" fill="#7b3320" />
      <path d="M96 392Q188 424 292 388L288 398Q188 432 101 402Z" fill="#d8683c" />
      <path d="M168 404V352Q190 334 214 352V404Q190 410 168 404Z" fill="#f4e6cf" />
      <path d="M160 354Q190 322 222 354Z" fill="#a4472a" />
      <path d="M0 52Q100 128 200 96T400 60" stroke="#0a2a35" strokeWidth="3" fill="none" />
      {bulbs.map((x, i) => {
        const y = [72, 96, 108, 108, 96, 84, 76, 68][i]!
        return (
          <g key={x}>
            <circle cx={x} cy={y + 12} r="17" fill="#ffd36b" opacity="0.28" />
            <circle cx={x} cy={y + 12} r="8" fill="#fff0bd" />
          </g>
        )
      })}
      <path d="M0 452Q90 424 190 446T400 440V500H0Z" fill="#0b3a33" />
      <path
        d="M14 470L22 430L30 468M52 462L64 422L70 460M108 460L112 428L124 458M330 456L344 414L350 454M366 452L384 420L388 450"
        fill="#17614f"
      />
      <path d="M0 476Q120 452 240 472T400 466V500H0Z" fill="#17614f" />
    </>
  )
}
