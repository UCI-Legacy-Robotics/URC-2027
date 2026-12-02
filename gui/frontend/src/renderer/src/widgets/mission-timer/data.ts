/**
 * Data the mission timer widget needs will need to be updated.
 * Question: should the timer be local to the frontend, or need backend state model data about configured mission durations,
 * mission name, and start/pause/reset commands?
 */

/**
 * Status of Mission Timer, as judged by the backend.
 * - `idle`: timer has not been started or has been reset, displays --:--
 * - `running`: timer has been started, displays remainingSeconds
 * - `paused`: timer has been paused, displays remainingSeconds
 * - `expired`: remainingSeconds <= 0, displays 00:00
 */

export type MissionTimerStatus = 'idle' | 'running' | 'paused' | 'expired'

export type MissionTimerData = {
  /** Seconds remaining. Updated about once per second while running. */
  remainingSeconds?: number
  /** Current countdown state. Missing until timer data arrives. */
  status?: MissionTimerStatus
  /** Current mission name, if available. */
  missionName?: string
}
