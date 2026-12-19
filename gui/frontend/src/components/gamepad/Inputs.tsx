import { cn } from 'cn'
import { ProgressBar } from '@renderer/components/ui/ProgressBar'
import { formatAxis } from './format'

/**
 * One stick as a dot in a square, up and right positive. No dot without a controller.
 * With a `label`, its values show underneath.
 */
export function Stick({
  label,
  x,
  y,
  live
}: {
  label?: string
  x: number | undefined
  y: number | undefined
  /** Whether the input reaches the rover (the deadman is held). */
  live: boolean
}): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="relative aspect-square border border-border bg-bg">
        <div className="absolute inset-x-0 top-1/2 h-px bg-border" />
        <div className="absolute inset-y-0 left-1/2 w-px bg-border" />
        {x !== undefined && y !== undefined && (
          <div
            className={cn(
              'absolute size-2 -translate-x-1/2 -translate-y-1/2',
              live ? 'bg-ok' : 'bg-fg-muted'
            )}
            style={{ left: `${50 + x * 50}%`, top: `${50 - y * 50}%` }}
          />
        )}
      </div>
      {label && (
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="tracking-wider text-fg-muted uppercase">{label}</span>
          <span className="font-mono text-fg-strong">
            {formatAxis(x) ?? '—'} {formatAxis(y) ?? '—'}
          </span>
        </div>
      )}
    </div>
  )
}

/** A bar filled out from the center to a stick axis's value, -1 to 1. */
function CenteredBar({
  value,
  live
}: {
  value: number | undefined
  live: boolean
}): React.JSX.Element {
  const v = value ?? 0
  return (
    <div className="relative h-1.5 min-w-0 bg-border">
      <div
        className={cn('absolute inset-y-0', live ? 'bg-ok' : 'bg-fg-muted')}
        style={{ left: `${50 + Math.min(v, 0) * 50}%`, width: `${Math.abs(v) * 50}%` }}
      />
      <div className="absolute -inset-y-0.5 left-1/2 w-px bg-fg" />
    </div>
  )
}

/**
 * One axis as a labeled bar with its value: a stick axis (-1 to 1) fills out from the
 * center, a trigger (0 to 1) from the left.
 */
export function AxisBar({
  label,
  value,
  live,
  stick = false
}: {
  label: string
  value: number | undefined
  live: boolean
  stick?: boolean
}): React.JSX.Element {
  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2 text-xs">
      <span className="w-6 tracking-wider text-fg-muted uppercase">{label}</span>
      {stick ? (
        <CenteredBar value={value} live={live} />
      ) : (
        <ProgressBar
          percent={value === undefined ? null : value * 100}
          tone={live ? 'ok' : 'neutral'}
        />
      )}
      <span className="w-10 text-right font-mono text-fg-strong">{formatAxis(value) ?? '—'}</span>
    </div>
  )
}
