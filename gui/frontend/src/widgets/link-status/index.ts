import { defineWidget } from '@renderer/core/registry'
import {
  useTelemetry,
  type TelemetryLinkStatus,
  type VideoRadioStatus
} from '@renderer/data/telemetry'
import { useVideoLink, type VideoLinkStatus } from '@renderer/data/videoLink'
import type { LinkStatusData, RadioLink } from './data'
import { LinkStatus } from './LinkStatus'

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

function useLinkStatusData(): LinkStatusData {
  const { link, videoRadio } = useTelemetry()
  return {
    telemetry: telemetryRadioLink(link),
    video: videoRadioLink(useVideoLink().link, videoRadio)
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
