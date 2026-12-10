import { cn } from 'cn'
import { levelTone } from '@renderer/lib/level'
import type { StatusTone } from './StatusPill'

const fillClass: Record<StatusTone, string> = {
  ok: 'bg-ok',
  primary: 'bg-primary',
  caution: 'bg-caution',
  fault: 'bg-fault',
  neutral: 'bg-fg-muted'
}

/**
 * A thin horizontal bar filled to `percent` (0–100), colored by level (see `levelTone`)
 * unless `tone` is given. Empty when `percent` is null.
 */
export function ProgressBar({
  percent,
  tone,
  className
}: {
  percent: number | null
  tone?: StatusTone
  className?: string
}): React.JSX.Element {
  const width = percent === null ? 0 : Math.min(100, Math.max(0, percent))
  return (
    <div className={cn('h-1.5 min-w-0 bg-border', className)}>
      <div
        className={cn('h-full', fillClass[tone ?? levelTone(percent)])}
        style={{ width: `${width}%` }}
      />
    </div>
  )
}
