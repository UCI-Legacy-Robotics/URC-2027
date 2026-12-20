import type { LinkState } from '@renderer/data/telemetryTypes'
import type { Freshness } from '@renderer/lib/freshness'
import { StatusPill, type StatusTone } from './StatusPill'

/** How current a widget's data is, or the state of the link it comes over when that isn't ok. */
export type PillFreshness = Freshness | Exclude<LinkState, 'ok'>

const look: Record<Exclude<PillFreshness, 'live'>, { label: string; tone: StatusTone }> = {
  none: { label: 'No data', tone: 'neutral' },
  stale: { label: 'Stale', tone: 'caution' },
  degraded: { label: 'Degraded', tone: 'caution' },
  lost: { label: 'Lost', tone: 'fault' }
}

/**
 * How current a widget's data is, for its header: gray `NO DATA` until anything arrives, amber
 * `STALE 12s` once it stops arriving, and for a radio link amber `DEGRADED 2.1s` or red
 * `LOST 14s`, with the age of the data. Nothing while it's live.
 */
export function FreshnessPill({
  freshness,
  ageMs,
  className
}: {
  freshness: PillFreshness
  /** Age of the data shown, ms. */
  ageMs?: number
  className?: string
}): React.JSX.Element | null {
  if (freshness === 'live') return null
  const { label, tone } = look[freshness]
  return (
    <StatusPill tone={tone} ageMs={freshness === 'none' ? undefined : ageMs} className={className}>
      {label}
    </StatusPill>
  )
}
