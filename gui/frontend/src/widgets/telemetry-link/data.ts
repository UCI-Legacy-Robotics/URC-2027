/**
 * Data the telemetry-link widget needs. This is its request to the message schema:
 * keep it accurate when the widget changes.
 */

import type { LinkSample, TelemetryLinkStatus } from '@renderer/data/telemetryTypes'

export interface TelemetryLinkData {
  /** Missing until the backend sends the first. */
  status?: TelemetryLinkStatus
  /** The last minute of statuses, oldest first, about one per second. */
  history: LinkSample[]
}
