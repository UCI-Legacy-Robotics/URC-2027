import type { MissionTimerData } from './data'

export const missionTimerFixtures = {
  /** Timer idle, waiting for start command. */
  idle: {
    status: 'idle'
  },
  /** Timer running normally. Preset values for mission title and remaining time. */
  runningScience: {
    status: 'running',
    remainingSeconds: 25 * 60 - 1,
    missionName: 'Science'
  },
  /** Timer paused. Preset values for mission title and remaining time. */
  pausedDelivery: {
    status: 'paused',
    remainingSeconds: 18 * 60 + 42,
    missionName: 'Delivery'
  },
  /** Timer expired. Preset values for mission title and remaining time. */
  expiredAutonomousNavigation: {
    status: 'expired',
    remainingSeconds: 0,
    missionName: 'Autonomous Navigation'
  },
  /** Timer data missing. */
  missingTimerData: {}
} satisfies Record<string, MissionTimerData>
