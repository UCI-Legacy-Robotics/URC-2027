/**
 * Data the jetson-stats widget needs. This is its request to the message schema:
 * keep it accurate when the widget changes.
 */

import type { JetsonSample, JetsonStats, LinkState } from '@renderer/data/telemetryTypes'

export interface JetsonStatsData {
  /** The latest stats. Missing until the first arrives. */
  stats?: JetsonStats
  /** Age of `stats`, ms. */
  ageMs?: number
  /** Health of the telemetry link the stats come over; they're stale unless `ok`. */
  link?: LinkState
  /** The last minute of stats, oldest first, about one per second. */
  history: JetsonSample[]
}
