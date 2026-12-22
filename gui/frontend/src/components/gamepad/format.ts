import type { StatusTone } from '@renderer/components/ui/StatusPill'
import type { GamepadButtons } from '@renderer/data/telemetryTypes'
import { freshness, type Freshness } from '@renderer/lib/freshness'
import type { GamepadData } from './Gamepad'

/** The backend sends the controller at 20 Hz, ms. */
const periodMs = 50

/** Whether there's a controller status yet and whether it's still arriving. */
export function gamepadFreshness(data: GamepadData | undefined): Freshness {
  if (!data?.status) return 'none'
  return freshness(data.ageMs ?? 0, periodMs)
}

/** The header pill: whether stick input reaches the rover, and if not, why. */
export function gamepadState(
  data: GamepadData | undefined
): { label: string; tone: StatusTone } | undefined {
  const status = data?.status
  if (!status) return undefined
  if (!status.connected) return { label: 'No controller', tone: 'fault' }
  return status.deadman
    ? { label: 'Drive enabled', tone: 'ok' }
    : { label: 'Hold LT', tone: 'caution' }
}

/** The buttons in groups by where they sit on the controller, each with its label. */
export const buttonGroups: { title: string; buttons: [keyof GamepadButtons, string][] }[] = [
  {
    title: 'Face',
    buttons: [
      ['a', 'A'],
      ['b', 'B'],
      ['x', 'X'],
      ['y', 'Y']
    ]
  },
  {
    title: 'Bumpers',
    buttons: [
      ['lb', 'LB'],
      ['rb', 'RB']
    ]
  },
  {
    title: 'D-pad',
    buttons: [
      ['dpadUp', 'Up'],
      ['dpadDown', 'Down'],
      ['dpadLeft', 'Left'],
      ['dpadRight', 'Right']
    ]
  },
  {
    title: 'Stick clicks',
    buttons: [
      ['leftStick', 'LS'],
      ['rightStick', 'RS']
    ]
  },
  {
    title: 'Center',
    buttons: [
      ['view', 'View'],
      ['xbox', 'Xbox'],
      ['menu', 'Menu']
    ]
  }
]

export function formatAxis(value: number | undefined): string | undefined {
  return value?.toFixed(2)
}
