/**
 * What the backend streams over `/ws/telemetry`, shared by the telemetry store and the
 * widgets that show it. Part of the widgets' request to the message schema: keep it
 * accurate when they change.
 */

/**
 * Health of one radio link, as judged by the backend.
 * - `ok`: packets arriving normally
 * - `degraded`: packets late or lossy (threshold set by the backend)
 * - `lost`: no packets for longer than the timeout
 */
export type LinkState = 'ok' | 'degraded' | 'lost'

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

/** Which of the rover's Raspberry Pis: the telemetry Pi (radio) or the CAN Pi (motors). */
export type PiName = 'telem' | 'can'

/** The Pi's throttle conditions (`vcgencmd get_throttled`), each true when set. */
export interface PiThrottleFlags {
  /** The 5 V supply sagged below about 4.63 V. */
  underVoltage: boolean
  /** ARM frequency capped. */
  freqCapped: boolean
  throttled: boolean
  /** Soft temperature limit reached. */
  softTempLimit: boolean
}

/**
 * A rover Raspberry Pi 4's load, memory, temperature and throttling: `PI_STATS`, about once a
 * second from each Pi. Null where the Pi couldn't read a value.
 */
export interface PiStats {
  /** Which Pi sent it; null for a Pi ID the backend doesn't know. */
  pi: PiName | null
  /** Mean load of the CPU cores, %. */
  cpuPercent: number | null
  /** Load of each of the 4 cores, %. */
  cpuCorePercent: (number | null)[]
  /** Current ARM clock, MHz. 600 when idle; drops below the usual maximum when throttled. */
  cpuFreqMHz: number | null
  /** RAM in use and total, MiB. */
  ramUsedMiB: number
  ramTotalMiB: number
  /** Swap in use and total, MiB. Total 0 when the Pi has no swap. */
  swapUsedMiB: number
  swapTotalMiB: number
  /** SoC temperature, °C. */
  cpuTempC: number | null
  /** SoC core voltage, V. */
  coreVolts: number | null
  /** What is happening now and what has happened since boot; null if unread. */
  throttle: { now: PiThrottleFlags; sinceBoot: PiThrottleFlags } | null
  /** Root filesystem used and total, MiB. */
  diskUsedMiB: number
  diskTotalMiB: number
  /** Time since the Pi booted, s. */
  uptimeS: number | null
}

/** One past `PiStats`, for the history graphs. */
export interface PiSample {
  /** When the backend received it, `Date.now()` ms. */
  receivedAt: number
  stats: PiStats
}

/** Signal at one end of the 900 MHz radio link. Null where the radio reports it as unknown. */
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

/**
 * The rover's side of the 5 GHz link, as the backend's probe sees it:
 * - `ok`: the rover's MediaMTX answered (see `streams` for which cameras are streaming)
 * - `unreachable`: no answer from the rover (5 GHz link down or rover off)
 * - `unknown`: the backend hasn't probed yet
 */
export type RoverVideoState = 'ok' | 'unreachable' | 'unknown'

/** The backend's probe of the rover's MediaMTX, every 2 s, and the base MediaMTX's state. */
export interface VideoLinkStatus {
  state: RoverVideoState
  detail: string | null
  /**
   * Whether the rover is streaming each camera path it was probed for, e.g.
   * `{ 'rover/front': true, 'rover/arm': false }`. Empty while the rover doesn't answer. A
   * path that isn't listed wasn't probed.
   */
  streams: Record<string, boolean>
  roverHost: string
  /** Time since the rover last answered, ms. Null if it hasn't answered since the backend started. */
  lastSeenMs: number | null
  /** Whether the base MediaMTX is running. */
  mediamtx: boolean
}

/** The base MediaMTX's running totals for one camera path, since the backend started. */
export interface VideoStreamStats {
  /** RTP packets lost between the rover and the base, counted from MediaMTX's log. */
  rtpPacketsLost: number
  /** Whether the base MediaMTX has the stream. */
  ready: boolean
  /** Missing while the base MediaMTX doesn't answer. */
  inboundBytes?: number
  /** Frames that arrived damaged. Missing while the base MediaMTX doesn't answer. */
  inboundFramesInError?: number
}

/** A drive wheel, in `WHEEL_STATUS` order. */
export type WheelName =
  'leftFront' | 'rightFront' | 'leftMiddle' | 'rightMiddle' | 'leftBack' | 'rightBack'

/** State a wheel's Roboclaw motor controller reports. */
export type MotorState = 'disabled' | 'enabled' | 'estop' | 'fault'

/** Control mode a wheel's Roboclaw motor controller reports. */
export type MotorControlMode = 'none' | 'dutyCycle' | 'current' | 'velocity' | 'position'

/**
 * How the CAN Pi's CAN manager is treating a motor controller (`ROVER_CAN_STATE`):
 * - `normal`: it sends the controller drive's commands
 * - `softBlock`: no new command from drive within the control timeout, so it sends 0 velocity
 *   instead; the controller is still answering. Clears on the next command.
 * - `hardBlock`: no CAN frames from the controller within the receive timeout, so it stops
 *   sending to it. Clears after 3 frames from the controller.
 */
export type MotorCanState = 'normal' | 'softBlock' | 'hardBlock'

/** Roboclaw error flags. */
export type MotorError =
  | 'estop'
  | 'overTemp'
  | 'logicBattHigh'
  | 'logicBattLow'
  | 'motor'
  | 'motorSpeed'
  | 'motorPosition'
  | 'motorCurrent'

/** Roboclaw warning flags. */
export type MotorWarning =
  'overCurrent' | 'mainBattHigh' | 'mainBattLow' | 'temp' | 'idle' | 'reset' | 'overRegen'

/** One drive wheel's motor controller. Null where the rover had no value. */
export interface Wheel {
  wheel: WheelName
  /** False when the rover hasn't heard from this controller for 0.5 s; every value is null. */
  reporting: boolean
  /** Output-shaft position from the encoder, rev. */
  positionRev: number | null
  /** Output-shaft speed from the encoder, rev/s. Positive drives the rover forward. */
  velocityRevS: number | null
  /** Ground speed the wheel would drive at without slip, m/s. */
  speedMS: number | null
  /** Motor current, A. */
  currentA: number | null
  /** Controller temperature, °C. */
  tempC: number | null
  motorState: MotorState | null
  controlMode: MotorControlMode | null
  canState: MotorCanState | null
  /** Error flags set, empty when none. */
  errors: MotorError[] | null
  /** Warning flags set, empty when none. The controller clears them once they're read. */
  warnings: MotorWarning[] | null
}

/**
 * The six drive wheels' motor controllers: `WHEEL_STATUS`, 5 Hz while drive is running and
 * nothing while it isn't.
 */
export interface WheelStatus {
  /** Left front, right front, left middle, right middle, left back, right back. */
  wheels: Wheel[]
}

/** One past `WheelStatus`, for the history graphs. */
export interface WheelSample {
  /** When the backend received it, `Date.now()` ms. */
  receivedAt: number
  status: WheelStatus
}

/** The base laptop's Xbox controller's sticks and triggers, after the backend's stick deadzone. */
export interface GamepadAxes {
  /** Sticks, -1 to 1, right positive. */
  leftX: number
  /** Sticks, -1 to 1, up positive. */
  leftY: number
  rightX: number
  rightY: number
  /** Triggers, 0 (released) to 1. The left trigger is the deadman switch. */
  leftTrigger: number
  rightTrigger: number
}

/** Each of the controller's buttons, true while pressed. The D-pad counts as four buttons. */
export interface GamepadButtons {
  a: boolean
  b: boolean
  x: boolean
  y: boolean
  lb: boolean
  rb: boolean
  view: boolean
  menu: boolean
  xbox: boolean
  leftStick: boolean
  rightStick: boolean
  dpadUp: boolean
  dpadDown: boolean
  dpadLeft: boolean
  dpadRight: boolean
}

/**
 * The base laptop's Xbox controller as the backend reads it, on `/ws/gamepad` at the rate
 * it sends `MANUAL_CONTROL` to the rover (20 Hz).
 */
export type GamepadStatus =
  | { connected: false; name: null; deadman: false; axes: null; buttons: null }
  | {
      connected: true
      /** The controller's name from the kernel, e.g. `Microsoft X-Box One pad`. */
      name: string
      /**
       * Whether the left trigger is held past the backend's deadman threshold. While it isn't,
       * the rover gets every stick and trigger as 0.
       */
      deadman: boolean
      axes: GamepadAxes
      buttons: GamepadButtons
    }
