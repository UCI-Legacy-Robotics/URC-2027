import type { PillFreshness } from '@renderer/components/ui/FreshnessPill'
import type { StatusTone } from '@renderer/components/ui/StatusPill'
import type {
  VideoLinkDirection,
  VideoLinkStats,
  VideoRadioState
} from '@renderer/data/telemetryTypes'
import { freshness } from '@renderer/lib/freshness'
import type { VideoLinkData } from './VideoLink'

/** The backend polls the base radio every 2 s, ms. */
const periodMs = 2000

/**
 * The link values to show, their age and how current they are: the latest while the radio reads
 * ok, the last good ones while the link is lost (`no-link`), none while the radio can't be read.
 */
export function shownLink(data: VideoLinkData | undefined): {
  freshness: PillFreshness
  link?: VideoLinkStats
  ageMs?: number
} {
  const status = data?.status
  if (!status) return { freshness: 'none' }
  if (status.state === 'no-link') return { freshness: 'lost', ...data?.lastLink }
  if (status.state !== 'ok') return { freshness: 'live' }
  const ageMs = status.ageMs ?? 0
  return { freshness: freshness(ageMs, periodMs), link: status.link ?? undefined, ageMs }
}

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
  'no-link': 'lost',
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
export function formatMcs(direction: VideoLinkDirection | undefined): string | null {
  if (direction?.mcs == null) return null
  return direction.streams ? `MCS ${direction.mcs} ×${direction.streams}` : `MCS ${direction.mcs}`
}
