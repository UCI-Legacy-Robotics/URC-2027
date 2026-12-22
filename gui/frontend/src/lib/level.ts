import type { StatusTone } from '@renderer/components/ui/StatusPill'
import type { LinkState } from '@renderer/data/telemetryTypes'

/**
 * Color of a 0–100 % level such as a load or a fill: green below 50 %, amber from 50 %,
 * red from 80 %. Bars and rings use it unless told otherwise.
 */
export function levelTone(percent: number | null): StatusTone {
  if (percent === null) return 'neutral'
  if (percent >= 80) return 'fault'
  if (percent >= 50) return 'caution'
  return 'ok'
}

/** A radio link's fade margin (signal above noise), dB: about 10 dB is the least a link needs to hold. */
export function marginTone(db: number | null | undefined): StatusTone {
  if (db === null || db === undefined) return 'neutral'
  if (db < 10) return 'fault'
  if (db < 20) return 'caution'
  return 'ok'
}

/** A radio link's health. */
export const linkStateTone: Record<LinkState, StatusTone> = {
  ok: 'ok',
  degraded: 'caution',
  lost: 'fault'
}

/** The worse fade margin of a link's ends, dB; null when neither reports one. */
export function worstMargin(...margins: (number | null | undefined)[]): number | null {
  const known = margins.filter((db): db is number => db !== null && db !== undefined)
  return known.length ? Math.min(...known) : null
}
