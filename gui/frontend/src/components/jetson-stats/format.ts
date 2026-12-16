import type { StatusTone } from '@renderer/components/ui/StatusPill'
import { isStale as isStaleStats } from '@renderer/lib/stale'
import type { JetsonStatsData } from './JetsonStats'

/** Whether the stats shown are out of date: the link isn't ok or they stopped arriving. */
export function isStale(data: JetsonStatsData | undefined): boolean {
  if (!data?.stats) return false
  return isStaleStats(data.ageMs ?? 0, data.link)
}

/** Junction temperature, by its own limits rather than `levelTone`: the Orin throttles near 99 °C. */
export function tjTone(celsius: number | null): StatusTone {
  if (celsius === null) return 'neutral'
  if (celsius >= 95) return 'fault'
  if (celsius >= 80) return 'caution'
  return 'neutral'
}
