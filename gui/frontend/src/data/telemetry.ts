import { useEffect } from 'react'
import { create } from 'zustand'
import type {
  JetsonSample,
  JetsonStats,
  LinkSample,
  PiName,
  PiSample,
  PiStats,
  TelemetryLinkStatus,
  VideoLinkStatus,
  VideoRadioSample,
  VideoRadioStatus,
  VideoStreamStats,
  WheelSample,
  WheelStatus
} from './telemetryTypes'
import { backendUrl } from './backend'
import { updateWheelLog, type WheelLogEntry } from './wheelLog'

export type { TelemetryLinkStatus, VideoLinkStatus, VideoRadioStatus, VideoStreamStats }

/** A rover message and when it arrived at the backend, as `Date.now()` ms. */
export interface Received<T> {
  receivedAt: number
  data: T
}

type TelemetryEvent =
  | { type: 'link'; data: TelemetryLinkStatus }
  | { type: 'videoRadio'; data: VideoRadioStatus }
  | { type: 'videoLink'; data: VideoLinkStatus }
  | { type: 'videoStats'; data: Record<string, VideoStreamStats> }
  | { type: 'jetsonStats'; ageMs: number; data: JetsonStats }
  | { type: 'piStats'; ageMs: number; data: PiStats }
  | { type: 'wheelStatus'; ageMs: number; data: WheelStatus }

interface TelemetryStore {
  /** Whether this window's WebSocket to the backend is open. */
  backend: 'unknown' | 'up' | 'down'
  /**
   * When the last event arrived from the backend, `Date.now()` ms: at least once a second
   * while connected. Ages are measured against this so they're computed outside render.
   */
  updatedAt: number
  link?: TelemetryLinkStatus
  /** The last `historyMs` of `link`, oldest first. */
  linkHistory: LinkSample[]
  /** The base 5 GHz radio, polled by the backend. */
  videoRadio?: VideoRadioStatus
  /** The last `historyMs` of `videoRadio`, oldest first. */
  videoRadioHistory: VideoRadioSample[]
  /** The rover's side of the 5 GHz link. */
  videoLink?: VideoLinkStatus
  /** The base MediaMTX's totals for each of the rover's camera paths, about once a second. */
  videoStats: Record<string, VideoStreamStats>
  jetsonStats?: Received<JetsonStats>
  /** The last `historyMs` of `jetsonStats`, oldest first. */
  jetsonHistory: JetsonSample[]
  /** The latest from each Pi; missing until that Pi's first arrives. */
  piStats: Partial<Record<PiName, Received<PiStats>>>
  /** The last `historyMs` of each Pi's stats, oldest first. */
  piHistory: Record<PiName, PiSample[]>
  wheelStatus?: Received<WheelStatus>
  /** The last `historyMs` of `wheelStatus`, oldest first. */
  wheelHistory: WheelSample[]
  /** Every error and warning the wheels have set since the connection opened, oldest first. */
  wheelLog: WheelLogEntry[]
}

/** How much history the store keeps, ms. */
export const historyMs = 60 * 1000

export const useTelemetryStore = create<TelemetryStore>()(() => ({
  backend: 'unknown',
  updatedAt: 0,
  linkHistory: [],
  videoRadioHistory: [],
  videoStats: {},
  jetsonHistory: [],
  piStats: {},
  piHistory: { telem: [], can: [] },
  wheelHistory: [],
  wheelLog: []
}))

const reconnectDelayMs = 1000
let users = 0
let socket: WebSocket | undefined
let reconnectTimer: ReturnType<typeof setTimeout> | undefined

function handle(event: TelemetryEvent): void {
  switch (event.type) {
    case 'link': {
      const now = Date.now()
      const history = useTelemetryStore.getState().linkHistory
      useTelemetryStore.setState({
        link: event.data,
        updatedAt: now,
        linkHistory: [
          ...history.filter((sample) => sample.receivedAt > now - historyMs),
          { receivedAt: now, status: event.data }
        ]
      })
      break
    }
    case 'videoRadio': {
      const now = Date.now()
      const { videoRadio: previous, videoRadioHistory: history } = useTelemetryStore.getState()
      // The backend sends this every second but polls the radio every 2 s: only a fresher
      // reading (a smaller age) goes into the history.
      const fresh =
        event.data.ageMs !== null &&
        (previous?.ageMs === null || previous === undefined || event.data.ageMs < previous.ageMs)
      useTelemetryStore.setState({
        videoRadio: event.data,
        updatedAt: now,
        videoRadioHistory: fresh
          ? [
              ...history.filter((sample) => sample.receivedAt > now - historyMs),
              { receivedAt: now - (event.data.ageMs ?? 0), status: event.data }
            ]
          : history
      })
      break
    }
    case 'videoLink':
      useTelemetryStore.setState({ videoLink: event.data, updatedAt: Date.now() })
      break
    case 'videoStats':
      useTelemetryStore.setState({ videoStats: event.data, updatedAt: Date.now() })
      break
    case 'jetsonStats': {
      const now = Date.now()
      const receivedAt = now - event.ageMs
      const history = useTelemetryStore.getState().jetsonHistory
      const since = receivedAt - historyMs
      useTelemetryStore.setState({
        updatedAt: now,
        jetsonStats: { receivedAt, data: event.data },
        jetsonHistory: [
          ...history.filter((sample) => sample.receivedAt > since),
          { receivedAt, stats: event.data }
        ]
      })
      break
    }
    case 'piStats': {
      const pi = event.data.pi
      if (pi === null) break
      const now = Date.now()
      const receivedAt = now - event.ageMs
      const { piStats, piHistory } = useTelemetryStore.getState()
      const since = receivedAt - historyMs
      useTelemetryStore.setState({
        updatedAt: now,
        piStats: { ...piStats, [pi]: { receivedAt, data: event.data } },
        piHistory: {
          ...piHistory,
          [pi]: [
            ...piHistory[pi].filter((sample) => sample.receivedAt > since),
            { receivedAt, stats: event.data }
          ]
        }
      })
      break
    }
    case 'wheelStatus': {
      const now = Date.now()
      const receivedAt = now - event.ageMs
      const { wheelHistory: history, wheelLog } = useTelemetryStore.getState()
      const since = receivedAt - historyMs
      useTelemetryStore.setState({
        updatedAt: now,
        wheelStatus: { receivedAt, data: event.data },
        wheelHistory: [
          ...history.filter((sample) => sample.receivedAt > since),
          { receivedAt, status: event.data }
        ],
        wheelLog: updateWheelLog(wheelLog, event.data, receivedAt)
      })
      break
    }
  }
}

function connect(): void {
  const ws = new WebSocket(`${backendUrl().replace(/^http/, 'ws')}/ws/telemetry`)
  socket = ws
  ws.onopen = () => useTelemetryStore.setState({ backend: 'up' })
  ws.onmessage = (message) => handle(JSON.parse(message.data as string) as TelemetryEvent)
  ws.onclose = () => {
    if (socket !== ws) return
    socket = undefined
    // Stale data would look live, so drop it until the backend is back.
    useTelemetryStore.setState({
      backend: 'down',
      link: undefined,
      linkHistory: [],
      videoRadio: undefined,
      videoRadioHistory: [],
      videoLink: undefined,
      videoStats: {},
      jetsonStats: undefined,
      jetsonHistory: [],
      piStats: {},
      piHistory: { telem: [], can: [] },
      wheelStatus: undefined,
      wheelHistory: [],
      wheelLog: []
    })
    if (users > 0) reconnectTimer = setTimeout(connect, reconnectDelayMs)
  }
}

/**
 * Rover telemetry, streamed from the backend over one WebSocket per window while any
 * component in the window uses it. Reconnects on its own.
 */
export function useTelemetry(): TelemetryStore {
  useEffect(() => {
    users += 1
    if (users === 1) connect()
    return () => {
      users -= 1
      if (users === 0) {
        clearTimeout(reconnectTimer)
        const ws = socket
        socket = undefined
        ws?.close()
      }
    }
  }, [])
  return useTelemetryStore()
}
