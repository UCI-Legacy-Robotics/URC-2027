import type { StatusTone } from '@renderer/components/ui/StatusPill'
import { roverFreshness, type Freshness } from '@renderer/lib/freshness'
import type { JetsonStatsData } from './JetsonStats'

/** `JETSON_STATS` arrives about once a second, ms. */
const periodMs = 1000

/** Whether there are stats yet and whether they're still arriving. */
export function statsFreshness(data: JetsonStatsData | undefined): Freshness {
  if (!data?.stats) return 'none'
  return roverFreshness(data.ageMs ?? 0, data.link, periodMs)
}

/** Junction temperature, by its own limits rather than `levelTone`: the Orin throttles near 99 °C. */
export function tjTone(celsius: number | null): StatusTone {
  if (celsius === null) return 'neutral'
  if (celsius >= 95) return 'fault'
  if (celsius >= 80) return 'caution'
  return 'neutral'
}
