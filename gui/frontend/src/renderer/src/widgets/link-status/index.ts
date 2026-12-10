import { defineWidget } from '@renderer/app/registry'
import { useTelemetry, type TelemetryLinkStatus } from '@renderer/data/telemetry'
import { useVideoLink, type VideoLinkStatus } from '@renderer/data/videoLink'
import type { LinkStatusData, RadioLink } from './data'
import { LinkStatus } from './LinkStatus'

/** The rover answering at all means the 5 GHz link is up, whether or not it's streaming. */
function videoRadioLink(link: VideoLinkStatus | undefined): RadioLink | undefined {
  if (!link || link.state === 'unknown') return undefined
  return {
    state: link.state === 'unreachable' ? 'lost' : 'ok',
    lastSeenMs: link.lastSeenMs ?? undefined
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

function useLinkStatusData(): LinkStatusData {
  return {
    telemetry: telemetryRadioLink(useTelemetry().link),
    video: videoRadioLink(useVideoLink().link)
  }
}

export default defineWidget<LinkStatusData>({
  id: 'link-status',
  title: 'Link status',
  area: 'top-bar', // top-bar widgets show on every screen
  order: 10,
  component: LinkStatus,
  // 900 MHz from the backend's MAVLink link health, 5 GHz from its rover probe.
  useData: useLinkStatusData
})
