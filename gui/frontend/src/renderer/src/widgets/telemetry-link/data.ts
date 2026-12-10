/**
 * Data the telemetry-link widget needs. This is its request to the message schema:
 * keep it accurate when the widget changes.
 */

import type { LinkState } from '@renderer/widgets/link-status/data'

/** Signal at one end of the radio link. Null where the radio reports it as unknown. */
export interface RadioEnd {
  /** Received signal strength, dBm. */
  rssiDbm: number | null
  /** Noise floor, dBm. */
  noiseDbm: number | null
  /** Signal above the noise floor, dB. Below about 10 dB the link is close to dropping. */
  marginDb: number | null
}

/** The base radio's own `RADIO_STATUS`, about once a second. */
export interface RadioStatus {
  /** Age of this status at the backend, ms. */
  ageMs: number
  /** What the base radio hears from the rover. */
  local: RadioEnd
  /** What the rover's radio hears from the base. */
  remote: RadioEnd
  /**
   * How full the base radio's transmit buffer is, %. High means we send more than the air
   * rate carries. (RADIO_STATUS reports the free space; the backend turns it around.)
   */
  txBufferPercent: number
  /** Packets the radio received damaged, counted since it powered on. */
  rxErrors: number
  /** Packets the radio repaired with error correction, counted since it powered on. */
  corrected: number
}

/** The telemetry link's health as the backend judges it, about once a second. */
export interface TelemetryLinkStatus {
  state: LinkState
  /** Time since the last packet from the rover, ms. Null if none since the backend started. */
  lastSeenMs: number | null
  /** Packets lost over the last 10 s, from MAVLink sequence gaps, %. Null until known. */
  lossPercent: number | null
  /** MAVLink messages per second from the rover, over the last 10 s. Null until known. */
  messagesPerSecond: number | null
  /** Bytes per second from the rover, over the last 10 s. Null until known. */
  bytesPerSecond: number | null
  /** Null if the radio sends no RADIO_STATUS (its MAVLink framing is off) or over UDP. */
  radio: RadioStatus | null
}

/** One past link status, for the history graphs. */
export interface LinkSample {
  /** When it arrived, `Date.now()` ms. */
  receivedAt: number
  status: TelemetryLinkStatus
}

export interface TelemetryLinkData {
  /** Missing until the backend sends the first. */
  status?: TelemetryLinkStatus
  /** The last 5 minutes of statuses, oldest first, about one per second. */
  history: LinkSample[]
}
