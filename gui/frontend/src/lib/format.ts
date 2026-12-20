/**
 * "4.2s", "42s", "3m", "1h 05m": how old a reading is. Seconds under a minute, with a decimal
 * under 10 s; whole minutes (rounded down) under an hour; then hours and minutes.
 */
export function formatAge(ms: number): string {
  if (ms < 10_000) return `${(Math.floor(ms / 100) / 10).toFixed(1)}s`
  if (ms < 60_000) return `${Math.floor(ms / 1000)}s`
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m`
  const minutes = Math.floor(ms / 60_000) % 60
  return `${Math.floor(ms / 3_600_000)}h ${String(minutes).padStart(2, '0')}m`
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

/** "14:03:27": a `Date.now()` time as local wall-clock time. */
export function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hourCycle: 'h23' })
}
