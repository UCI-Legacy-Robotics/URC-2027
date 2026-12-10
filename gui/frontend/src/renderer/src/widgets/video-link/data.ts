/**
 * Data the video-link widget needs. This is its request to the message schema:
 * keep it accurate when the widget changes.
 */

/** Signal at one end of the 5 GHz link. Null where the radio doesn't report it. */
export interface VideoRadioEnd {
  /** Received signal strength, dBm. */
  signalDbm: number | null
  /** Noise floor, dBm. */
  noiseDbm: number | null
  /** Signal above the noise floor, dB. */
  marginDb: number | null
  /** airMAX carrier to interference-plus-noise ratio, dB: how clean the signal is. */
  cinrDb: number | null
  /** This radio's transmit power, dBm. */
  txPowerDbm: number | null
}

/** One direction of the 5 GHz link. */
export interface VideoLinkDirection {
  /** Data actually flowing, Mbit/s. */
  throughputMbps: number | null
  /** What the link could carry at its current rate, Mbit/s. */
  capacityMbps: number | null
  /** Modulation and coding index in use; higher is faster and needs a cleaner signal. */
  mcs: number | null
  /** Spatial streams in use (1 or 2). */
  streams: number | null
  /** airOS's own 0–100 link score. */
  linkScore: number | null
}

/** The 5 GHz link as the base radio reports it. */
export interface VideoLinkStats {
  frequencyMhz: number | null
  channelWidthMhz: number | null
  /** How long the two radios have been linked, s. */
  linkUptimeS: number | null
  /** What the base radio hears from the rover. */
  base: VideoRadioEnd
  /** What the rover radio hears from the base. */
  rover: VideoRadioEnd
  /** The direction video travels. */
  roverToBase: VideoLinkDirection
  baseToRover: VideoLinkDirection
  roverRadio: {
    model: string | null
    cpuPercent: number | null
    temperatureC: number | null
    uptimeS: number | null
  }
}

/**
 * - `ok`: the base radio answered and is linked to the rover radio
 * - `no-link`: the base radio answered but has no link to the rover radio
 * - `unreachable`: the base radio didn't answer
 * - `login-failed`: the base radio rejected the backend's login
 * - `unknown`: not polled yet
 * - `off`: no radio configured in the backend
 */
export type VideoRadioState = 'ok' | 'no-link' | 'unreachable' | 'login-failed' | 'unknown' | 'off'

/** The backend's poll of the base 5 GHz radio, every 2 s. */
export interface VideoRadioStatus {
  state: VideoRadioState
  /** Why the radio couldn't be read, when it couldn't. */
  detail: string | null
  /** The base radio's address. */
  host: string | null
  /** Time since the radio last answered, ms. Null if it never has. */
  ageMs: number | null
  /** Null unless `state` is `ok`. */
  link: VideoLinkStats | null
}

/** One past status, for the history graphs. */
export interface VideoRadioSample {
  /** When it arrived, `Date.now()` ms. */
  receivedAt: number
  status: VideoRadioStatus
}

export interface VideoLinkData {
  /** Missing until the backend sends the first. */
  status?: VideoRadioStatus
  /** The last 5 minutes of statuses, oldest first. */
  history: VideoRadioSample[]
}
