import type { StatusTone } from './StatusPill'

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
