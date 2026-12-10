import type { StatusTone } from '@renderer/components/StatusPill'
import type { TelemetryLinkStatus } from './data'

/** Radio status older than this no longer describes the link, ms. */
const radioStaleAfterMs = 3000

/** The radio's status, or null when there is none or it has stopped arriving. */
export function freshRadio(status: TelemetryLinkStatus | undefined): TelemetryLinkStatus['radio'] {
  const radio = status?.radio ?? null
  return radio && radio.ageMs <= radioStaleAfterMs ? radio : null
}

/** Fade margin: about 10 dB is the least a radio link needs to hold. */
export function marginTone(db: number | null | undefined): StatusTone {
  if (db === null || db === undefined) return 'neutral'
  if (db < 10) return 'fault'
  if (db < 20) return 'caution'
  return 'ok'
}

/** Packet loss: the backend calls the link degraded above 20 %. */
export function lossTone(percent: number | null | undefined): StatusTone {
  if (percent === null || percent === undefined) return 'neutral'
  if (percent > 20) return 'fault'
  if (percent > 2) return 'caution'
  return 'ok'
}

/** "62 B/s", "1.4 kB/s". */
export function formatRate(bytesPerSecond: number): string {
  return bytesPerSecond < 1000
    ? `${Math.round(bytesPerSecond)} B/s`
    : `${(bytesPerSecond / 1000).toFixed(1)} kB/s`
}

export const stateTone: Record<TelemetryLinkStatus['state'], StatusTone> = {
  ok: 'ok',
  degraded: 'caution',
  lost: 'fault'
}
