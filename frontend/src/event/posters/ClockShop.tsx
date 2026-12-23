/** Mặt đồng hồ có số chạy ngược, treo trong tiệm. */
export function ClockShop() {
  const center = { x: 238, y: 232 }
  const around = (step: number, radius: number) => {
    const angle = (step * Math.PI) / 30
    return { x: center.x + Math.sin(angle) * radius, y: center.y - Math.cos(angle) * radius }
  }
  return (
    <>
      <rect width="400" height="500" fill="#123c36" />
      <path d="M0 0H400V500H330V0H300V500H0Z" fill="#0e302c" />
      <circle cx={center.x + 14} cy={center.y + 18} r="196" fill="#08211e" />
      <circle cx={center.x} cy={center.y} r="196" fill="#c98a35" />
      <path d="M99 94A196 196 0 0 1 434 232H416A178 178 0 0 0 112 107Z" fill="#f0bf6a" />
      <circle cx={center.x} cy={center.y} r="172" fill="#8f5a1f" />
      <circle cx={center.x} cy={center.y} r="164" fill="#f7ead0" />
      <path d="M238 68A164 164 0 0 1 238 396 200 200 0 0 0 238 68Z" fill="#e9d3a8" />
      {Array.from({ length: 60 }, (_, i) => {
        const isHour = i % 5 === 0
        const from = around(i, isHour ? 146 : 153)
        const to = around(i, 159)
        return (
          <line
            key={i}
            x1={from.x}
            y1={from.y}
            x2={to.x}
            y2={to.y}
            stroke="#2a201a"
            strokeWidth={isHour ? 5 : 2}
          />
        )
      })}
      <g fontSize="34" fontWeight="800" textAnchor="middle" fill="#2a201a">
        {Array.from({ length: 12 }, (_, i) => {
          const { x, y } = around(-(i + 1) * 5, 121)
          return (
            <text key={i} x={x} y={y + 12}>
              {i + 1}
            </text>
          )
        })}
      </g>
      <g strokeLinecap="round" fill="none">
        <path d="M238 232L176 168" stroke="#2a201a" strokeWidth="14" />
        <path d="M238 232L300 128" stroke="#2a201a" strokeWidth="9" />
        <path d="M214 272L262 192L318 100" stroke="#d2452f" strokeWidth="4" />
      </g>
      <path d="M96 330A172 172 0 0 0 160 386" stroke="#d2452f" strokeWidth="6" fill="none" />
      <path d="M90 316L112 326L88 342Z" fill="#d2452f" />
      <circle cx={center.x} cy={center.y} r="12" fill="#c98a35" />
      <circle cx={center.x - 3} cy={center.y - 3} r="5" fill="#f7ead0" />
      <path d="M0 452H400V500H0Z" fill="#5b3216" />
      <path d="M0 452H400V462H0Z" fill="#9a5c2a" />
      <g>
        <rect x="26" y="396" width="52" height="56" rx="8" fill="#d2452f" />
        <circle cx="52" cy="422" r="18" fill="#f7ead0" />
        <path d="M52 422V410M52 422L43 427" stroke="#2a201a" strokeWidth="3" fill="none" />
        <circle cx="38" cy="392" r="9" fill="#c98a35" />
        <circle cx="66" cy="392" r="9" fill="#c98a35" />
      </g>
      <path d="M96 452V410Q118 378 140 410V452Z" fill="#c98a35" />
      <circle cx="118" cy="422" r="14" fill="#f7ead0" />
      <path d="M118 422V413M118 422L125 425" stroke="#2a201a" strokeWidth="3" fill="none" />
    </>
  )
}
