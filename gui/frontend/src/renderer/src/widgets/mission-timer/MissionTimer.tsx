import { StatusPill, type StatusTone } from '@renderer/design/StatusPill'
import type { WidgetProps } from '@renderer/app/registry'
import type { MissionTimerStatus, MissionTimerData } from './data'

const presentation: Record<MissionTimerStatus, { label: string; tone: StatusTone }> = {
  idle: { label: 'Idle', tone: 'neutral' },
  running: { label: 'Running', tone: 'ok' },
  paused: { label: 'Paused', tone: 'caution' },
  expired: { label: 'Expired', tone: 'fault' }
}

/** Creates string that displays the timer to the user." */
function formatTime(seconds?: number): string {
  /** Timer is idle, or unexpected seconds input (i.e. infinity) */
  if (seconds == undefined || !Number.isFinite(seconds)) return '--:--'

  /** Calculates floored seconds and minutes for timer. */
  const flooredSeconds = Math.max(0, Math.floor(seconds))
  const secondsRemaining = flooredSeconds % 60
  const minutesRemaining = Math.floor(flooredSeconds / 60)

  /** padStart used to ensure final string is padded with '0' until desired length, 2 characters. */
  return `${String(minutesRemaining).padStart(2, '0')}:${String(secondsRemaining).padStart(2, '0')}`
}

/** Displays mission timer state, timer value will come from MissionTimerData. Read-only: sends no commands. */
export function MissionTimer({ data }: WidgetProps<MissionTimerData>): React.JSX.Element {
  const status = data?.status
  const statusInfo = status ? presentation[status] : { label: 'No data', tone: 'neutral' as const }
  const time = formatTime(data?.remainingSeconds)

  return (
    <div
      className="flex items-center gap-2"
      aria-label={`Mission timer: ${statusInfo.label}, ${time}`}
    >
      <span className="text-sm font-medium">{data?.missionName ?? 'Mission'}</span>
      <StatusPill tone={statusInfo.tone}>{statusInfo.label}</StatusPill>
      <span className="font-mono tabular-nums" aria-label={`${time} remaining`}>
        {time}
      </span>
    </div>
  )
}
