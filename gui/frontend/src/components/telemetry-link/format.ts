import type { PillFreshness } from '@renderer/components/ui/FreshnessPill'
import type { StatusTone } from '@renderer/components/ui/StatusPill'
import type { TelemetryLinkStatus } from '@renderer/data/telemetryTypes'
import { freshness } from '@renderer/lib/freshness'

/** The RFD900x sends `RADIO_STATUS` about once a second, ms. */
const radioPeriodMs = 1000

/** The radio's status, or null when there is none or it has stopped arriving. */
export function freshRadio(status: TelemetryLinkStatus | undefined): TelemetryLinkStatus['radio'] {
  const radio = status?.radio ?? null
  return radio && freshness(radio.ageMs, radioPeriodMs) === 'live' ? radio : null
}

/** Why there's no radio status to show, or null when there is one or no link status yet. */
export function radioStatusNote(status: TelemetryLinkStatus | undefined): string | null {
  if (!status || freshRadio(status)) return null
  return status.radio
    ? 'The radio stopped sending its status.'
    : 'No status from the radio: the RFD900x only sends one with MAVLink framing on (S6:MAVLINK=1), and never over UDP.'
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

/** Whether there's a link status yet and, if the link isn't ok, how it isn't. */
export function linkFreshness(status: TelemetryLinkStatus | undefined): PillFreshness {
  if (!status) return 'none'
  return status.state === 'ok' ? 'live' : status.state
}
