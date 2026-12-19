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
}

export const useGamepadStore = create<GamepadStore>()(() => ({ backend: 'unknown' }))

const reconnectDelayMs = 1000
let users = 0
let socket: WebSocket | undefined
let reconnectTimer: ReturnType<typeof setTimeout> | undefined

function connect(): void {
  const ws = new WebSocket(`${backendUrl().replace(/^http/, 'ws')}/ws/gamepad`)
  socket = ws
  ws.onopen = () => useGamepadStore.setState({ backend: 'up' })
  ws.onmessage = (message) =>
    useGamepadStore.setState({ status: JSON.parse(message.data as string) as GamepadStatus })
  ws.onclose = () => {
    if (socket !== ws) return
    socket = undefined
    useGamepadStore.setState({ backend: 'down', status: undefined })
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
