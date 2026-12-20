import type { Freshness } from '@renderer/lib/freshness'
import { formatAge } from '@renderer/lib/format'
import { StatusPill } from './StatusPill'

/**
 * How current a widget's data is, for its header: gray `NO DATA` until anything arrives, amber
 * `STALE 12s` with the data's age once it stops arriving, nothing while it's live.
 */
export function FreshnessPill({
  freshness,
  ageMs,
  className
}: {
  freshness: Freshness
  /** Age of the data shown, ms. */
  ageMs?: number
  className?: string
}): React.JSX.Element | null {
  if (freshness === 'none') return <StatusPill className={className}>No data</StatusPill>
  if (freshness === 'live') return null
  return (
    <StatusPill tone="caution" className={className}>
      Stale{ageMs !== undefined && ` ${formatAge(ageMs)}`}
    </StatusPill>
  )
}
