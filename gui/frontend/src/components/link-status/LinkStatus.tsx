import { StatusPill } from '@renderer/components/ui/StatusPill'
import { useTelemetry } from '@renderer/data/telemetry'
import type {
  LinkState,
  TelemetryLinkStatus,
  VideoRadioSample,
  VideoRadioStatus
} from '@renderer/data/telemetryTypes'
import { ageSince, freshness } from '@renderer/lib/freshness'
import { linkStateTone } from '@renderer/lib/level'

export interface RadioLink {
  state: LinkState
  /** Time since the link was last heard (900 MHz) or last up (5 GHz), ms. Missing if never. */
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
  /** 5 GHz link: video and media files. Missing while the base radio can't be read. */
  video?: RadioLink
}

function LinkPill({ label, link }: { label: string; link?: RadioLink }): React.JSX.Element {
  if (!link) {
    return <StatusPill tone="neutral">{label} —</StatusPill>
  }
  return (
    <StatusPill
      tone={linkStateTone[link.state]}
      ageMs={link.state === 'ok' ? undefined : link.lastSeenMs}
    >
      {label} {link.state}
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

/**
 * The 5 GHz link as the base radio sees it: lost when it has lost the rover radio, unknown
 * while it can't be read or its last answer is stale (polled every 2 s).
 */
function videoRadioLink(
  radio: VideoRadioStatus | undefined,
  history: VideoRadioSample[],
  now: number
): RadioLink | undefined {
  if (radio?.state === 'no-link') {
    const lastUp = history.findLast((sample) => sample.status.link)
    return { state: 'lost', lastSeenMs: ageSince(lastUp?.receivedAt, now) }
  }
  if (radio?.state !== 'ok' || freshness(radio.ageMs, 2000) !== 'live') return undefined
  return { state: 'ok', rssiDbm: radio.link?.base.signalDbm ?? undefined }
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
 * `LinkStatusPills` fed from the backend: its own connection from the telemetry WebSocket,
 * 900 MHz from its MAVLink link health, 5 GHz from its poll of the base radio.
 */
export function LinkStatus(): React.JSX.Element {
  const { backend, link, videoRadio, videoRadioHistory, updatedAt } = useTelemetry()
  return (
    <LinkStatusPills
      data={{
        backend,
        telemetry: telemetryRadioLink(link),
        video: videoRadioLink(videoRadio, videoRadioHistory, updatedAt)
      }}
    />
  )
}
