import { useEffect } from 'react'
import { create } from 'zustand'
import type { LinkState } from '@renderer/widgets/link-status/data'
import { backendUrl } from './backend'

/** The telemetry link's health, as the backend judges it from MAVLink packets. */
export interface TelemetryLinkStatus {
  state: LinkState
  /** Time since the last packet from the rover, ms. Null if none since the backend started. */
  lastSeenMs: number | null
  /** Packets lost over the last 10 s, from MAVLink sequence gaps. Null until known. */
  lossPercent: number | null
}

/** `JETSON_STATS` from the rover, about once a second. Null where the Jetson didn't report. */
export interface JetsonStats {
  cpuPercent: number | null
  /** One per core slot (8); null for an offline or absent core. */
  cpuCorePercent: (number | null)[]
  gpuPercent: number | null
  ramUsedMiB: number
  ramTotalMiB: number
  swapUsedMiB: number
  swapTotalMiB: number
  cpuTempC: number | null
  gpuTempC: number | null
  /** Hottest junction; thermal throttling acts on this. */
  tjTempC: number | null
  powerW: number | null
  fanPercent: number | null
  diskUsedMiB: number
  diskTotalMiB: number
  /** Power mode, e.g. `MAXN_SUPER`. */
  nvpmodel: string
  jetsonClocks: boolean
  uptimeS: number
}

/** A rover message and when it arrived at the backend, as `Date.now()` ms. */
export interface Received<T> {
  receivedAt: number
  data: T
}

type TelemetryEvent =
  | { type: 'link'; data: TelemetryLinkStatus }
  | { type: 'jetsonStats'; ageMs: number; data: JetsonStats }

interface TelemetryStore {
  /** Whether this window's WebSocket to the backend is open. */
  backend: 'unknown' | 'up' | 'down'
  link?: TelemetryLinkStatus
  jetsonStats?: Received<JetsonStats>
}

export const useTelemetryStore = create<TelemetryStore>()(() => ({ backend: 'unknown' }))

const reconnectDelayMs = 1000
let users = 0
let socket: WebSocket | undefined
let reconnectTimer: ReturnType<typeof setTimeout> | undefined

function handle(event: TelemetryEvent): void {
  switch (event.type) {
    case 'link':
      useTelemetryStore.setState({ link: event.data })
      break
    case 'jetsonStats':
      useTelemetryStore.setState({
        jetsonStats: { receivedAt: Date.now() - event.ageMs, data: event.data }
      })
      break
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
    useTelemetryStore.setState({ backend: 'down', link: undefined, jetsonStats: undefined })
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
