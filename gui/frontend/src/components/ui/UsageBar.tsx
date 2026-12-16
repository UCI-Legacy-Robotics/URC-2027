import { gib } from '@renderer/lib/format'
import { ProgressBar } from './ProgressBar'

/**
 * A labelled `used / total GiB` readout over a bar, e.g. RAM or disk. Shows `—` while the
 * values are missing and `none` when the total is 0 (no swap).
 */
export function UsageBar({
  label,
  usedMiB,
  totalMiB
}: {
  label: string
  usedMiB: number | undefined
  totalMiB: number | undefined
}): React.JSX.Element {
  const missing = usedMiB === undefined || totalMiB === undefined
  const none = totalMiB === 0
  return (
    <div className="min-w-0">
      <div className="flex items-baseline gap-2 text-xs">
        <span className="tracking-wider text-fg-muted uppercase">{label}</span>
        <span className="ml-auto font-mono text-fg">
          {missing
            ? '—'
            : none
              ? 'none'
              : `${gib(usedMiB).toFixed(1)} / ${gib(totalMiB).toFixed(1)} GiB`}
        </span>
      </div>
      <ProgressBar percent={missing || none ? null : (100 * usedMiB) / totalMiB} className="mt-1" />
    </div>
  )
}
