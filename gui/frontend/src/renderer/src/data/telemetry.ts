import { useEffect } from 'react'
import { create } from 'zustand'
import type { JetsonSample, JetsonStats } from '@renderer/widgets/jetson-stats/data'
import type { LinkSample, TelemetryLinkStatus } from '@renderer/widgets/telemetry-link/data'
import { backendUrl } from './backend'

export type { TelemetryLinkStatus }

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
  /**
   * When the last event arrived from the backend, `Date.now()` ms: at least once a second
   * while connected. Ages are measured against this so they're computed outside render.
   */
  updatedAt: number
  link?: TelemetryLinkStatus
  /** The last `historyMs` of `link`, oldest first. */
  linkHistory: LinkSample[]
  jetsonStats?: Received<JetsonStats>
  /** The last `historyMs` of `jetsonStats`, oldest first. */
  jetsonHistory: JetsonSample[]
}

/** How much history the store keeps, ms. */
export const historyMs = 5 * 60 * 1000

export const useTelemetryStore = create<TelemetryStore>()(() => ({
  backend: 'unknown',
  updatedAt: 0,
  linkHistory: [],
  jetsonHistory: []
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
      jetsonStats: undefined,
      jetsonHistory: []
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
