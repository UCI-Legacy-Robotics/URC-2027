import type { StatusTone } from '@renderer/components/ui/StatusPill'
import type { VideoLinkDirection, VideoRadioState } from '@renderer/data/telemetryTypes'

export const stateTone: Record<VideoRadioState, StatusTone> = {
  ok: 'ok',
  'no-link': 'fault',
  unreachable: 'fault',
  'login-failed': 'caution',
  unknown: 'neutral',
  off: 'neutral'
}

export const stateLabel: Record<VideoRadioState, string> = {
  ok: 'ok',
  'no-link': 'no link',
  unreachable: 'unreachable',
  'login-failed': 'login failed',
  unknown: 'unknown',
  off: 'off'
}

/** How much of the direction's capacity is in use, %. */
export function usagePercent(direction: VideoLinkDirection | undefined): number | null {
  const { throughputMbps, capacityMbps } = direction ?? {}
  if (throughputMbps == null || !capacityMbps) return null
  return (100 * throughputMbps) / capacityMbps
}

/** "MCS 7 ×2", the modulation index and number of streams. */
export function formatRate(direction: VideoLinkDirection | undefined): string | null {
  if (direction?.mcs == null) return null
  return direction.streams ? `MCS ${direction.mcs} ×${direction.streams}` : `MCS ${direction.mcs}`
}

/** The worse margin of the two ends. */
export function worstMargin(
  a: number | null | undefined,
  b: number | null | undefined
): number | null {
  const margins = [a, b].filter((db): db is number => db !== null && db !== undefined)
  return margins.length ? Math.min(...margins) : null
}
