import type { StatusTone } from '@renderer/components/ui/StatusPill'
import type { JetsonStatsData } from './JetsonStats'

/** Stats older than this are stale even while the link reports ok, ms. */
const staleAfterMs = 3000

/** Whether the stats shown are out of date: the link isn't ok or they stopped arriving. */
export function isStale(data: JetsonStatsData | undefined): boolean {
  if (!data?.stats) return false
  return data.link !== 'ok' || (data.ageMs ?? 0) > staleAfterMs
}

export function gib(mib: number): number {
  return mib / 1024
}

/** Junction temperature, by its own limits rather than `levelTone`: the Orin throttles near 99 °C. */
export function tjTone(celsius: number | null): StatusTone {
  if (celsius === null) return 'neutral'
  if (celsius >= 95) return 'fault'
  if (celsius >= 80) return 'caution'
  return 'neutral'
}
