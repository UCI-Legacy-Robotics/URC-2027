import type { StatusTone } from '@renderer/components/StatusPill'
import type { JetsonStatsData } from './data'

/** Stats older than this are stale even while the link reports ok, ms. */
const staleAfterMs = 3000

/** Whether the stats shown are out of date: the link isn't ok or they stopped arriving. */
export function isStale(data: JetsonStatsData | undefined): boolean {
  if (!data?.stats) return false
  return data.link !== 'ok' || (data.ageMs ?? 0) > staleAfterMs
}

/** "0.4s", "12s", "3m": how old the shown stats are. */
export function formatAge(ms: number): string {
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)}s`
  if (ms < 120_000) return `${Math.round(ms / 1000)}s`
  return `${Math.round(ms / 60_000)}m`
}

/** "42s", "11m 05s", "1h 00m 12s", "3d 4h 05m 12s". */
export function formatUptime(totalSeconds: number): string {
  const seconds = Math.floor(totalSeconds) % 60
  const minutes = Math.floor(totalSeconds / 60) % 60
  const hours = Math.floor(totalSeconds / 3600) % 24
  const days = Math.floor(totalSeconds / 86400)
  const pad = (n: number): string => String(n).padStart(2, '0')
  if (days > 0) return `${days}d ${hours}h ${pad(minutes)}m ${pad(seconds)}s`
  if (hours > 0) return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`
  if (minutes > 0) return `${minutes}m ${pad(seconds)}s`
  return `${seconds}s`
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
