/**
 * Data the video-link widget needs. This is its request to the message schema:
 * keep it accurate when the widget changes.
 */

import type { VideoRadioSample, VideoRadioStatus } from '@renderer/data/telemetryTypes'

export interface VideoLinkData {
  /** Missing until the backend sends the first. */
  status?: VideoRadioStatus
  /** The last minute of statuses, oldest first. */
  history: VideoRadioSample[]
}
