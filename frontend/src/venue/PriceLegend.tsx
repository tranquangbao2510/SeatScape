import type { PriceTier } from './seatPrices'

export function PriceLegend({ tiers }: { tiers: PriceTier[] }) {
  return (
    <ul className="seat-legend price-legend" aria-label="Màu theo giá vé">
      {tiers.map(({ color, text, places }) => (
        <li key={color}>
          <span aria-hidden="true" style={{ background: color }} />
          <strong>{text}</strong> {places}
        </li>
      ))}
    </ul>
  )
}
