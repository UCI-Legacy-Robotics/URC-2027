import { useEffect, useState } from 'react'
import { formatUptime } from '@renderer/components/format'

/**
 * The Jetson's uptime, counting up every second from `seconds` while `running`. Remount it
 * (with a `key`) when a new reading arrives so the count restarts from that reading.
 */
export function Uptime({
  seconds,
  running
}: {
  seconds: number
  running: boolean
}): React.JSX.Element {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setElapsed((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [running])
  return <>{formatUptime(seconds + elapsed)}</>
}
