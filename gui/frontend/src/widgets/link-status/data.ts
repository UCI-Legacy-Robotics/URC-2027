/**
 * Data the link-status widget needs. This is its request to the message schema:
 * keep it accurate when the widget changes.
 */

import type { LinkState } from '@renderer/data/telemetryTypes'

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
