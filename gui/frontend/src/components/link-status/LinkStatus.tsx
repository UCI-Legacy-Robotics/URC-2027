import { StatusPill } from '@renderer/components/ui/StatusPill'
import { useTelemetry } from '@renderer/data/telemetry'
import type {
  LinkState,
  TelemetryLinkStatus,
  VideoLinkStatus,
  VideoRadioStatus
} from '@renderer/data/telemetryTypes'
import { formatAge } from '@renderer/lib/format'
import { freshness } from '@renderer/lib/freshness'
import { linkStateTone } from '@renderer/lib/level'

export interface RadioLink {
  state: LinkState
  /** Time since the last packet was received, in milliseconds. Missing if never heard. */
  lastSeenMs?: number
  /** Received signal strength in dBm, if the radio reports it (RFD900x does). */
  rssiDbm?: number
}

/** Updated about once per second. */
export interface LinkStatusData {
  /** This window's WebSocket to the backend. Every other value is missing while it's `down`. */
  backend?: 'unknown' | 'up' | 'down'
  /** 900 MHz RFD900x link: MAVLink telemetry and all commands. Missing until first heard. */
  telemetry?: RadioLink
  /** 5 GHz link: video and media files. Missing until first heard. */
  video?: RadioLink
}

function LinkPill({ label, link }: { label: string; link?: RadioLink }): React.JSX.Element {
  if (!link) {
    return <StatusPill tone="neutral">{label} —</StatusPill>
  }
  return (
    <StatusPill tone={linkStateTone[link.state]}>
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

/**
 * Health of the backend connection and the 900 MHz telemetry and 5 GHz video links. Read-only:
 * sends no commands.
 */
export function LinkStatusPills({ data }: { data: LinkStatusData | undefined }): React.JSX.Element {
  return (
    <div className="flex items-center gap-2">
      {data?.backend === 'down' && <StatusPill tone="fault">Backend down</StatusPill>}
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
  // RADIO_STATUS, about 1 Hz, no longer describes the link once it stops arriving.
  const radio = link.radio && freshness(link.radio.ageMs, 1000) === 'live' ? link.radio : undefined
  return {
    state: link.state,
    lastSeenMs: link.lastSeenMs,
    rssiDbm: radio?.local.rssiDbm ?? undefined
  }
}

/**
 * `LinkStatusPills` fed from the backend: its own connection from the telemetry WebSocket, 900 MHz from its MAVLink link health, 5 GHz from
 * its rover probe.
 */
export function LinkStatus(): React.JSX.Element {
  const { backend, link, videoLink, videoRadio } = useTelemetry()
  return (
    <LinkStatusPills
      data={{
        backend,
        telemetry: telemetryRadioLink(link),
        video: videoRadioLink(videoLink, videoRadio)
      }}
    />
  )
}
