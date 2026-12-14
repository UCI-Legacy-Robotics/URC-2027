import type { LinkState } from '@renderer/data/telemetryTypes'

/** Stats older than this are stale even while the link reports ok, ms. */
const staleAfterMs = 3000

/**
 * Whether stats from the rover are out of date: the telemetry link they come over isn't ok,
 * or they stopped arriving. False while there are none (`ageMs` undefined).
 */
export function isStale(ageMs: number | undefined, link: LinkState | undefined): boolean {
  if (ageMs === undefined) return false
  return link !== 'ok' || ageMs > staleAfterMs
}
