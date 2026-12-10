/**
 * Data the jetson-stats widget needs. This is its request to the message schema:
 * keep it accurate when the widget changes.
 */

import type { LinkState } from '@renderer/widgets/link-status/data'

/**
 * The rover Jetson's load, memory, temperatures and power: `JETSON_STATS`, about once a
 * second. Null where the Jetson didn't report a value.
 */
export interface JetsonStats {
  /** Mean load of the online CPU cores, %. */
  cpuPercent: number | null
  /** Load of each core slot (8), %; null for an offline or absent core. */
  cpuCorePercent: (number | null)[]
  /** GPU load, %. */
  gpuPercent: number | null
  /** RAM in use and total, MiB. */
  ramUsedMiB: number
  ramTotalMiB: number
  /** Swap in use and total, MiB. Total 0 when the Jetson has no swap. */
  swapUsedMiB: number
  swapTotalMiB: number
  /** CPU and GPU temperatures, °C. */
  cpuTempC: number | null
  gpuTempC: number | null
  /** Hottest junction, °C. Thermal throttling acts on this. */
  tjTempC: number | null
  /** Total module input power, W. */
  powerW: number | null
  /** Fan speed, %. */
  fanPercent: number | null
  /** Root filesystem used and total, MiB. */
  diskUsedMiB: number
  diskTotalMiB: number
  /** Power mode, e.g. `MAXN_SUPER`. */
  nvpmodel: string
  /** Whether jetson_clocks is on. */
  jetsonClocks: boolean
  /** Time since the Jetson booted, s. */
  uptimeS: number
}

/** One past `JetsonStats`, for the history graphs. */
export interface JetsonSample {
  /** When the backend received it, `Date.now()` ms. */
  receivedAt: number
  stats: JetsonStats
}

export interface JetsonStatsData {
  /** The latest stats. Missing until the first arrives. */
  stats?: JetsonStats
  /** Age of `stats`, ms. */
  ageMs?: number
  /** Health of the telemetry link the stats come over; they're stale unless `ok`. */
  link?: LinkState
  /** The last 5 minutes of stats, oldest first, about one per second. */
  history: JetsonSample[]
}
