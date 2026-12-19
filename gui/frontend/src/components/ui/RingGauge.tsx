import { cn } from 'cn'
import { levelTone } from '@renderer/lib/level'
import type { StatusTone } from './StatusPill'

const strokeClass: Record<StatusTone, string> = {
  ok: 'stroke-ok',
  primary: 'stroke-primary',
  caution: 'stroke-caution',
  fault: 'stroke-fault',
  neutral: 'stroke-fg-muted'
}

const radius = 15.5
const circumference = 2 * Math.PI * radius

/**
 * A value as a ring with the number inside and a label under it. By default a 0–100 %
 * `percent`, colored by level (see `levelTone`) unless `tone` is given.
 *
 * With `max`, it shows `value` instead: the ring fills `value / max` and the number shows
 * `digits` decimals with `unit` after the label. `centered` is for signed values: the ring fills
 * clockwise from the top for positive values and counter-clockwise for negative ones, full at
 * ±`max`. Values past `max` show a full ring. In this mode the ring is `tone`, default `ok`.
 *
 * A missing value shows an empty ring and `—`.
 */
export function RingGauge({
  label,
  percent,
  value,
  max,
  unit,
  digits = 0,
  centered = false,
  tone,
  className
}: {
  label: string
  percent?: number | null
  value?: number | null
  max?: number
  unit?: string
  digits?: number
  centered?: boolean
  tone?: StatusTone
  className?: string
}): React.JSX.Element {
  const scaled = max !== undefined
  const shown = (scaled ? value : percent) ?? null
  const full = scaled ? max : 100
  const fill = shown === null ? 0 : Math.min(1, Math.abs(shown) / full)
  const reverse = centered && shown !== null && shown < 0
  const stroke = scaled ? (tone ?? 'ok') : (tone ?? levelTone(shown))
  return (
    <div className={cn('flex flex-col items-center gap-1', className)}>
      <div className="relative size-12">
        <svg viewBox="0 0 36 36" className="size-full -rotate-90" aria-hidden="true">
          <circle
            cx="18"
            cy="18"
            r={radius}
            fill="none"
            strokeWidth="3"
            className="stroke-border"
          />
          <circle
            cx="18"
            cy="18"
            r={radius}
            fill="none"
            strokeWidth="3"
            strokeDasharray={`${fill * circumference} ${circumference}`}
            // The SVG is turned a quarter left, so flipping its y axis mirrors the ring left to
            // right: the fill runs counter-clockwise from the top.
            transform={reverse ? 'translate(0 36) scale(1 -1)' : undefined}
            className={strokeClass[stroke]}
          />
        </svg>
        <span className="absolute inset-0 grid place-items-center font-mono text-xs text-fg-strong">
          {shown === null ? '—' : scaled ? shown.toFixed(digits) : `${Math.round(shown)}%`}
        </span>
      </div>
      <span className="text-xs tracking-wider text-fg-muted uppercase">
        {label}
        {scaled && unit && <span className="ml-1 normal-case">{unit}</span>}
      </span>
    </div>
  )
}
