import type { MotorError, MotorWarning, WheelName, WheelStatus } from './telemetryTypes'

/** One time a wheel's controller set an error or warning flag. */
export type WheelLogEntry = {
  wheel: WheelName
  /** When the flag first arrived set, `Date.now()` ms. */
  setAt: number
  /** When it first arrived clear again; missing while it's still set. */
  clearedAt?: number
} & ({ kind: 'error'; flag: MotorError } | { kind: 'warning'; flag: MotorWarning })

/** The oldest entries are dropped past this, so a flag that keeps toggling can't grow it forever. */
const maxEntries = 1000

/**
 * `log` with `status` applied: a new entry for each flag that turned on, and `clearedAt` on the
 * open entry of each flag that turned off. A wheel that isn't reporting changes nothing, since
 * its flags are unknown rather than clear.
 */
export function updateWheelLog(
  log: WheelLogEntry[],
  status: WheelStatus,
  at: number
): WheelLogEntry[] {
  const active = new Map<WheelName, Set<string>>()
  for (const wheel of status.wheels) {
    if (wheel.errors === null || wheel.warnings === null) continue
    active.set(wheel.wheel, new Set([...wheel.errors, ...wheel.warnings]))
  }
  const open = new Set<string>()
  let changed = false
  const next = log.map((entry) => {
    const flags = active.get(entry.wheel)
    if (entry.clearedAt !== undefined || !flags) return entry
    if (flags.has(entry.flag)) {
      open.add(`${entry.wheel}/${entry.flag}`)
      return entry
    }
    changed = true
    return { ...entry, clearedAt: at }
  })
  for (const wheel of status.wheels) {
    if (wheel.errors === null || wheel.warnings === null) continue
    const entries: WheelLogEntry[] = [
      ...wheel.errors.map((flag) => ({
        wheel: wheel.wheel,
        kind: 'error' as const,
        flag,
        setAt: at
      })),
      ...wheel.warnings.map((flag) => ({
        wheel: wheel.wheel,
        kind: 'warning' as const,
        flag,
        setAt: at
      }))
    ]
    for (const entry of entries) {
      if (open.has(`${entry.wheel}/${entry.flag}`)) continue
      next.push(entry)
      changed = true
    }
  }
  if (!changed) return log
  return next.length > maxEntries ? next.slice(-maxEntries) : next
}
