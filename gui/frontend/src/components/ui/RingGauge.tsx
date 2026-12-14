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
 * A 0–100 % value as a ring with the number inside and a label under it, colored by level
 * (see `levelTone`) unless `tone` is given. A missing value shows an empty ring and `—`.
 */
export function RingGauge({
  label,
  percent,
  tone,
  className
}: {
  label: string
  percent: number | null | undefined
  tone?: StatusTone
  className?: string
}): React.JSX.Element {
  const value = percent ?? null
  const fill = value === null ? 0 : Math.min(100, Math.max(0, value)) / 100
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
            className={strokeClass[tone ?? levelTone(value)]}
          />
        </svg>
        <span className="absolute inset-0 grid place-items-center font-mono text-xs text-fg-strong">
          {value === null ? '—' : `${Math.round(value)}%`}
        </span>
      </div>
      <span className="text-xs tracking-wider text-fg-muted uppercase">{label}</span>
    </div>
  )
}
