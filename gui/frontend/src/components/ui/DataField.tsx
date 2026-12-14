import type { ReactNode } from 'react'
import { cn } from 'cn'
import type { StatusTone } from './StatusPill'

const toneClass: Record<StatusTone, string> = {
  ok: 'text-ok',
  primary: 'text-primary',
  caution: 'text-caution',
  fault: 'text-fault',
  neutral: 'text-fg-strong'
}

/** Label-over-value cell for data grids. A missing `value` shows as `—`. */
export function DataField({
  label,
  value,
  unit,
  tone = 'neutral',
  className
}: {
  label: string
  value: ReactNode
  unit?: string
  tone?: StatusTone
  className?: string
}): React.JSX.Element {
  const missing = value === null || value === undefined
  return (
    <div className={cn('min-w-0', className)}>
      <div className="truncate text-xs tracking-wider text-fg-muted uppercase">{label}</div>
      <div className={cn('truncate font-mono text-sm', toneClass[missing ? 'neutral' : tone])}>
        {missing ? '—' : value}
        {!missing && unit && <span className="ml-0.5 text-xs text-fg-muted">{unit}</span>}
      </div>
    </div>
  )
}
