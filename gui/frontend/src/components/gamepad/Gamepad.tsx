import { DetailsTrigger } from '@renderer/components/ui/DetailsTrigger'
import { FreshnessPill } from '@renderer/components/ui/FreshnessPill'
import { SectionHeader } from '@renderer/components/ui/SectionHeader'
import { StaleDim } from '@renderer/components/ui/StaleDim'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { Dialog } from '@renderer/components/ui/dialog'
import { useGamepad } from '@renderer/data/gamepad'
import type { GamepadStatus } from '@renderer/data/telemetryTypes'
import { ageSince } from '@renderer/lib/freshness'
import { gamepadFreshness, gamepadState } from './format'
import { GamepadDetails } from './GamepadDetails'
import { AxisBar, Stick } from './Inputs'

export interface GamepadData {
  /** The controller at 20 Hz. Missing until the first arrives and while the backend is down. */
  status?: GamepadStatus
  /** Age of `status`, ms. */
  ageMs?: number
}

/**
 * The base laptop's Xbox controller as the backend reads it and sends it to the rover:
 * whether drive input is enabled (the left trigger deadman), both sticks and both
 * triggers. DETAILS opens the controller's name, every value and the buttons. Read-only:
 * sends no commands.
 */
export function GamepadPanel({ data }: { data: GamepadData | undefined }): React.JSX.Element {
  const state = gamepadState(data)
  const freshness = gamepadFreshness(data)
  const status = data?.status?.connected ? data.status : undefined
  const live = freshness === 'live' && (status?.deadman ?? false)
  const axes = status?.axes

  return (
    <section>
      <Dialog>
        <SectionHeader
          title="Gamepad"
          actions={
            <>
              <FreshnessPill freshness={freshness} ageMs={data?.ageMs} />
              {freshness === 'live' && state && (
                <StatusPill tone={state.tone}>{state.label}</StatusPill>
              )}
              <DetailsTrigger />
            </>
          }
        />
        <GamepadDetails data={data} />
      </Dialog>

      <StaleDim stale={freshness === 'stale'} className="flex flex-col gap-3 p-2">
        <div className="grid grid-cols-2 gap-3">
          <Stick label="Left" x={axes?.leftX} y={axes?.leftY} live={live} />
          <Stick label="Right" x={axes?.rightX} y={axes?.rightY} live={live} />
        </div>
        <div className="flex flex-col gap-1.5">
          <AxisBar label="LT" value={axes?.leftTrigger} live={live} />
          <AxisBar label="RT" value={axes?.rightTrigger} live={live} />
        </div>
      </StaleDim>
    </section>
  )
}

/** `GamepadPanel` fed from the backend's `/ws/gamepad`. */
export function Gamepad(): React.JSX.Element {
  const { status, receivedAt, updatedAt } = useGamepad()
  return <GamepadPanel data={{ status, ageMs: ageSince(receivedAt, updatedAt) }} />
}
