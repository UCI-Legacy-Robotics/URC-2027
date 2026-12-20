import type { LinkState } from '@renderer/data/telemetryTypes'

/**
 * How current a widget's data is: `none` until anything has arrived, `stale` once it has
 * stopped arriving, `live` otherwise.
 */
export type Freshness = 'none' | 'live' | 'stale'

/** Data is stale after this many expected updates go missing… */
const missedUpdates = 3
/** …but never sooner than this, ms, so a fast source doesn't flicker on a short gap. */
const minStaleAfterMs = 3000

/** How old data from a source that updates every `periodMs` may get before it's stale, ms. */
export function staleAfterMs(periodMs: number): number {
  return Math.max(minStaleAfterMs, missedUpdates * periodMs)
}

/** Freshness of data `ageMs` old from a source that updates every `periodMs`. */
export function freshness(ageMs: number | null | undefined, periodMs: number): Freshness {
  if (ageMs === null || ageMs === undefined) return 'none'
  return ageMs > staleAfterMs(periodMs) ? 'stale' : 'live'
}

/**
 * Freshness of data from the rover that comes over the 900 MHz telemetry link: also stale
 * while that link isn't ok, since nothing newer can arrive.
 */
export function roverFreshness(
  ageMs: number | undefined,
  link: LinkState | undefined,
  periodMs: number
): Freshness {
  const fresh = freshness(ageMs, periodMs)
  return fresh === 'live' && link !== 'ok' ? 'stale' : fresh
}

/** Age of a message received at `receivedAt`, measured at `now`; both `Date.now()` ms. */
export function ageSince(receivedAt: number | undefined, now: number): number | undefined {
  return receivedAt === undefined ? undefined : Math.max(0, now - receivedAt)
}
