import { useState } from 'react'
import type { DaySale } from '../data/types'
import { rupee } from '../lib/format'

/**
 * 40-day daily sales bars with a dashed average line and a hover/tap tooltip.
 * Single series, so no legend: the card title names it.
 */
export function SalesChart({ sales }: { sales: DaySale[] }) {
  const days = [...sales].reverse() // oldest → today, left → right
  const [hover, setHover] = useState<number | null>(null)
  const W = 400
  const H = 150
  const padTop = 12
  const padBottom = 20
  const max = 9500
  const min = 0
  const padLeft = 30
  const slot = (W - padLeft) / days.length
  const barW = Math.max(3, slot - 3)
  const y = (v: number) => padTop + (1 - (v - min) / (max - min)) * (H - padTop - padBottom)
  const avg = days.reduce((s, d) => s + d.total, 0) / days.length

  const pick = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect()
    const x = ((clientX - r.left) / r.width) * W - padLeft
    const i = Math.floor(x / slot)
    setHover(Math.max(0, Math.min(days.length - 1, i)))
  }

  const h = hover !== null ? days[hover]! : null

  return (
    <div className="relative">
      <div className="mb-1 h-10">
        {h ? (
          <div className="text-sm">
            <span className="text-base font-semibold tabular-nums">{rupee(h.total)}</span>
            <span className="ml-2 text-muted-foreground">
              {new Date(h.date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
            <span className="block text-xs text-muted-foreground">
              Cash {rupee(h.cash)} · UPI {rupee(h.upi)} · Udhaar {rupee(h.udhaar)}
            </span>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Tap or hover a bar to see that day</p>
        )}
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none"
        role="img"
        aria-label={`Daily sales for the last ${days.length} days, average ${rupee(avg)}`}
        onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
        onPointerLeave={() => setHover(null)}
      >
        {/* recessive grid */}
        {[3000, 6000, 9000].map((v) => (
          <line key={v} x1={padLeft} x2={W} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeWidth={1} />
        ))}
        {days.map((d, i) => {
          const x = padLeft + i * slot + (slot - barW) / 2
          const top = y(d.total)
          const bottom = y(0)
          const r = Math.min(4, barW / 2)
          const isToday = i === days.length - 1
          const fill = hover === i ? 'var(--fg)' : isToday ? 'var(--primary-hover)' : 'var(--primary)'
          return (
            <path
              key={d.date}
              d={`M${x},${bottom} L${x},${top + r} Q${x},${top} ${x + r},${top} L${x + barW - r},${top} Q${x + barW},${top} ${x + barW},${top + r} L${x + barW},${bottom} Z`}
              fill={fill}
              opacity={hover === null || hover === i ? 1 : 0.45}
              className="origin-bottom [transform-box:fill-box] animate-[grow-y_700ms_var(--ease-out-expo)_both] transition-opacity duration-200"
              style={{ animationDelay: `${i * 14}ms` }}
            />
          )
        })}
        {[3000, 6000, 9000].map((v) => (
          <text key={v} x={padLeft - 6} y={y(v) + 3} fontSize={10} fill="var(--muted-fg)" textAnchor="end">
            ₹{v / 1000}K
          </text>
        ))}
        <line x1={padLeft} x2={W} y1={y(avg)} y2={y(avg)} stroke="var(--fg)" strokeWidth={1} strokeDasharray="3 3" />
        <text x={W - 2} y={y(avg) - 5} fontSize={11} fontWeight={700} fill="var(--fg)" textAnchor="end" stroke="var(--card)" strokeWidth={3} paintOrder="stroke">
          avg {rupee(avg)}
        </text>
        <text x={padLeft} y={H - 4} fontSize={9} fill="var(--muted-fg)">
          {days.length} days ago
        </text>
        <text x={W} y={H - 4} fontSize={9} fill="var(--fg)" fontWeight={600} textAnchor="end">
          Today
        </text>
      </svg>
    </div>
  )
}
