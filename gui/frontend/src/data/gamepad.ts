import { useEffect } from 'react'
import { create } from 'zustand'
import { backendUrl } from './backend'
import type { GamepadStatus } from './telemetryTypes'

export type { GamepadStatus }

interface GamepadStore {
  /** Whether this window's WebSocket to the backend is open. */
  backend: 'unknown' | 'up' | 'down'
  /** Missing until the first arrives, and while the backend is down. */
  status?: GamepadStatus
  /** When `status` arrived, `Date.now()` ms. */
  receivedAt?: number
  /**
   * `Date.now()` ms, updated with every status and at least once a second while connected, so
   * a stalled stream still shows its age.
   */
  updatedAt: number
}

export const useGamepadStore = create<GamepadStore>()(() => ({ backend: 'unknown', updatedAt: 0 }))

const reconnectDelayMs = 1000
let users = 0
let socket: WebSocket | undefined
let reconnectTimer: ReturnType<typeof setTimeout> | undefined

function connect(): void {
  const ws = new WebSocket(`${backendUrl().replace(/^http/, 'ws')}/ws/gamepad`)
  socket = ws
  let tick: ReturnType<typeof setInterval> | undefined
  ws.onopen = () => {
    useGamepadStore.setState({ backend: 'up', updatedAt: Date.now() })
    tick = setInterval(() => useGamepadStore.setState({ updatedAt: Date.now() }), 1000)
  }
  ws.onmessage = (message) => {
    const now = Date.now()
    useGamepadStore.setState({
      status: JSON.parse(message.data as string) as GamepadStatus,
      receivedAt: now,
      updatedAt: now
    })
  }
  ws.onclose = () => {
    clearInterval(tick)
    if (socket !== ws) return
    socket = undefined
    useGamepadStore.setState({ backend: 'down', status: undefined, receivedAt: undefined })
    if (users > 0) reconnectTimer = setTimeout(connect, reconnectDelayMs)
  }
}

/**
 * The base laptop's Xbox controller, streamed from the backend at 20 Hz over one WebSocket
 * per window while any component in the window uses it. Reconnects on its own.
 */
export function useGamepad(): GamepadStore {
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
  return useGamepadStore()
}
