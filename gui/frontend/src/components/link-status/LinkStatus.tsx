import { StatusPill, type StatusTone } from '@renderer/components/ui/StatusPill'
import { useTelemetry } from '@renderer/data/telemetry'
import type {
  LinkState,
  TelemetryLinkStatus,
  VideoRadioStatus
} from '@renderer/data/telemetryTypes'
import { useVideoLink, type VideoLinkStatus } from '@renderer/data/videoLink'

export interface RadioLink {
  state: LinkState
  /** Time since the last packet was received, in milliseconds. Missing if never heard. */
  lastSeenMs?: number
  /** Received signal strength in dBm, if the radio reports it (RFD900x does). */
  rssiDbm?: number
}

/** Updated about once per second. */
export interface LinkStatusData {
  /** 900 MHz RFD900x link: MAVLink telemetry and all commands. Missing until first heard. */
  telemetry?: RadioLink
  /** 5 GHz link: video and media files. Missing until first heard. */
  video?: RadioLink
}

const tone: Record<LinkState, StatusTone> = {
  ok: 'ok',
  degraded: 'caution',
  lost: 'fault'
}

/** "0.4s", "12s": time since the last packet, shown once a link isn't healthy. */
function formatAge(ms: number): string {
  return ms < 10_000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms / 1000)}s`
}

function LinkPill({ label, link }: { label: string; link?: RadioLink }): React.JSX.Element {
  if (!link) {
    return <StatusPill tone="neutral">{label} —</StatusPill>
  }
  return (
    <StatusPill tone={tone[link.state]}>
      {label} {link.state}
      {link.state !== 'ok' && link.lastSeenMs !== undefined && (
        <span className="opacity-70">{formatAge(link.lastSeenMs)}</span>
      )}
      {link.state === 'ok' && link.rssiDbm !== undefined && (
        <span className="opacity-70">{Math.round(link.rssiDbm)} dBm</span>
      )}
    </StatusPill>
  )
}

/** Health of the 900 MHz telemetry and 5 GHz video links. Read-only: sends no commands. */
export function LinkStatusPills({ data }: { data: LinkStatusData | undefined }): React.JSX.Element {
  return (
    <div className="flex items-center gap-2">
      <LinkPill label="900 MHz" link={data?.telemetry} />
      <LinkPill label="5 GHz" link={data?.video} />
    </div>
  )
}

/** The rover answering at all means the 5 GHz link is up, whether or not it's streaming. */
function videoRadioLink(
  link: VideoLinkStatus | undefined,
  radio: VideoRadioStatus | undefined
): RadioLink | undefined {
  if (!link || link.state === 'unknown') return undefined
  return {
    state: link.state === 'unreachable' ? 'lost' : 'ok',
    lastSeenMs: link.lastSeenMs ?? undefined,
    rssiDbm: radio?.link?.base.signalDbm ?? undefined
  }
}

function telemetryRadioLink(link: TelemetryLinkStatus | undefined): RadioLink | undefined {
  if (!link || link.lastSeenMs === null) return undefined
  // RADIO_STATUS older than a few seconds no longer describes the link.
  const radio = link.radio && link.radio.ageMs <= 3000 ? link.radio : undefined
  return {
    state: link.state,
    lastSeenMs: link.lastSeenMs,
    rssiDbm: radio?.local.rssiDbm ?? undefined
  }
}

/**
 * `LinkStatusPills` fed from the backend: 900 MHz from its MAVLink link health, 5 GHz from
 * its rover probe.
 */
export function LinkStatus(): React.JSX.Element {
  const { link, videoRadio } = useTelemetry()
  const video = useVideoLink().link
  return (
    <LinkStatusPills
      data={{ telemetry: telemetryRadioLink(link), video: videoRadioLink(video, videoRadio) }}
    />
  )
}
