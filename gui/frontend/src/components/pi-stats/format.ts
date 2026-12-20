import type { StatusTone } from '@renderer/components/ui/StatusPill'
import type { PiName, PiStats, PiThrottleFlags } from '@renderer/data/telemetryTypes'
import { roverFreshness, type Freshness } from '@renderer/lib/freshness'
import type { PiData } from './PiStats'

export const piTitles: Record<PiName, string> = { telem: 'Telem Pi', can: 'CAN Pi' }

/** Each Pi sends `PI_STATS` about once a second, ms. */
const periodMs = 1000

/** Whether there are stats from the Pi yet and whether they're still arriving. */
export function statsFreshness(data: PiData | undefined): Freshness {
  if (!data?.stats) return 'none'
  return roverFreshness(data.ageMs ?? 0, data.link, periodMs)
}

/** SoC temperature: the Pi 4 firmware starts throttling at 80 °C. */
export function tempTone(celsius: number | null): StatusTone {
  if (celsius === null) return 'neutral'
  if (celsius >= 80) return 'fault'
  if (celsius >= 75) return 'caution'
  return 'neutral'
}

function slowed(flags: PiThrottleFlags): boolean {
  return flags.freqCapped || flags.throttled || flags.softTempLimit
}

/** The clock is amber while the Pi is holding it down; a low clock when idle is normal. */
export function clockTone(stats: PiStats): StatusTone {
  return stats.throttle && slowed(stats.throttle.now) ? 'caution' : 'neutral'
}

/**
 * The one power or throttle pill for a Pi's header, most urgent first: under-voltage now,
 * throttling now, then either of them earlier since boot. None when all is clear or unread.
 */
export function throttlePill(stats: PiStats): { label: string; tone: StatusTone } | null {
  const throttle = stats.throttle
  if (!throttle) return null
  if (throttle.now.underVoltage) return { label: 'Under-voltage', tone: 'fault' }
  if (slowed(throttle.now)) return { label: 'Throttled', tone: 'caution' }
  if (throttle.sinceBoot.underVoltage) return { label: 'UV since boot', tone: 'neutral' }
  if (slowed(throttle.sinceBoot)) return { label: 'Thr since boot', tone: 'neutral' }
  return null
}
