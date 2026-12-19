import { cn } from 'cn'
import type { StatusTone } from './StatusPill'

const strokeClass: Record<StatusTone, string> = {
  ok: 'stroke-ok',
  primary: 'stroke-primary',
  caution: 'stroke-caution',
  fault: 'stroke-fault',
  neutral: 'stroke-fg-muted'
}

/**
 * The dial's track: 270° clockwise from bottom left to bottom right, around a circle of radius
 * 16 centered in a 40 × 40 box, leaving the bottom quarter open for the label. Drawn with
 * `pathLength` 100, so 50 is the top.
 */
const track = 'M 8.686 31.314 A 16 16 0 1 1 31.314 31.314'

/**
 * A value as a 270° dial, like a speedometer: the number in the middle with its unit under it,
 * and the label in the open bottom of the dial. The dial fills `value / max` clockwise from the
 * bottom left. `centered` is for signed values: zero is at the top, positive values fill
 * clockwise and negative ones counter-clockwise, full at ±`max`. Values past `max` show a full
 * dial. A missing value shows an empty dial and `—`.
 */
export function ArcGauge({
  label,
  value,
  max,
  unit,
  digits = 0,
  centered = false,
  tone = 'ok',
  className
}: {
  label: string
  value: number | null | undefined
  max: number
  unit?: string
  digits?: number
  centered?: boolean
  tone?: StatusTone
  className?: string
}): React.JSX.Element {
  const shown = value ?? null
  const fill = shown === null ? 0 : Math.min(1, Math.abs(shown) / max)
  // Dash patterns along a track of length 100: a gap up to where the fill starts, then the fill.
  const dash = !centered
    ? `${fill * 100} 100`
    : shown !== null && shown < 0
      ? `0 ${50 - fill * 50} ${fill * 50} 100`
      : `0 50 ${fill * 50} 100`
  return (
    <div className={cn('relative aspect-square w-24', className)}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 size-full" aria-hidden="true">
        <path d={track} pathLength={100} fill="none" strokeWidth="2.5" className="stroke-border" />
        <path
          d={track}
          pathLength={100}
          fill="none"
          strokeWidth="2.5"
          strokeDasharray={dash}
          className={strokeClass[tone]}
        />
        {centered && (
          <line x1="20" y1="1.5" x2="20" y2="6.5" strokeWidth="0.75" className="stroke-fg-muted" />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-sm text-fg-strong">
          {shown === null ? '—' : shown.toFixed(digits)}
        </span>
        {unit && <span className="font-mono text-xs text-fg-muted">{unit}</span>}
      </div>
      <span className="absolute inset-x-0 bottom-0 text-center text-xs tracking-wider text-fg-muted uppercase">
        {label}
      </span>
    </div>
  )
}
