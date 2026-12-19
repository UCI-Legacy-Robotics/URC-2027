import { Gamepad } from '@renderer/components/gamepad/Gamepad'
import { JetsonStats } from '@renderer/components/jetson-stats/JetsonStats'
import { PiStats } from '@renderer/components/pi-stats/PiStats'
import { TelemetryLink } from '@renderer/components/telemetry-link/TelemetryLink'
import { VideoLink } from '@renderer/components/video-link/VideoLink'
import { WheelStatus } from '@renderer/components/wheel-status/WheelStatus'

/** A faint label where nothing is placed yet, so the layout stays visible. */
function EmptyArea({ label }: { label: string }): React.JSX.Element {
  return (
    <div className="grid h-full place-items-center text-xs tracking-wider text-fg-muted uppercase opacity-40">
      {label}
    </div>
  )
}

/** The map console: left panel, map in the center, right panel. */
export function MainScreen(): React.JSX.Element {
  return (
    <div className="flex min-h-0 flex-1">
      <aside className="w-72 shrink-0 overflow-y-auto border-r border-border bg-panel">
        {/* The links first: everything else on the rover is only as current as they are. */}
        <TelemetryLink />
        <VideoLink />
        <JetsonStats />
        <PiStats />
      </aside>
      <main className="relative min-w-0 flex-1">
        <EmptyArea label="main · center" />
      </main>
      <aside className="w-80 shrink-0 overflow-y-auto border-l border-border bg-panel">
        <Gamepad />
        <WheelStatus />
      </aside>
    </div>
  )
}
