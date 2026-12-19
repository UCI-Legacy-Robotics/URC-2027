import { SectionHeader } from '@renderer/components/ui/SectionHeader'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { Dialog, DialogTrigger } from '@renderer/components/ui/dialog'
import { useGamepad } from '@renderer/data/gamepad'
import type { GamepadStatus } from '@renderer/data/telemetryTypes'
import { gamepadState } from './format'
import { GamepadDetails } from './GamepadDetails'
import { AxisBar, Stick } from './Inputs'

export interface GamepadData {
  /** `down` while the backend's WebSocket is closed. */
  backend: 'unknown' | 'up' | 'down'
  /** The controller at 20 Hz. Missing until the first arrives. */
  status?: GamepadStatus
}

/**
 * The base laptop's Xbox controller as the backend reads it and sends it to the rover:
 * whether drive input is enabled (the left trigger deadman), both sticks and both
 * triggers. DETAILS opens the controller's name, every value and the buttons. Read-only:
 * sends no commands.
 */
export function GamepadPanel({ data }: { data: GamepadData | undefined }): React.JSX.Element {
  const state = gamepadState(data)
  const status = data?.status?.connected ? data.status : undefined
  const live = status?.deadman ?? false
  const axes = status?.axes

  return (
    <section>
      <Dialog>
        <SectionHeader
          title="Gamepad"
          actions={
            <>
              {state && <StatusPill tone={state.tone}>{state.label}</StatusPill>}
              <DialogTrigger className="px-1 text-xs tracking-wider text-fg-muted uppercase hover:text-fg-strong focus-visible:text-primary focus-visible:outline-none">
                Details
              </DialogTrigger>
            </>
          }
        />
        <GamepadDetails data={data} />
      </Dialog>

      <div className="flex flex-col gap-3 p-2">
        <div className="grid grid-cols-2 gap-3">
          <Stick label="Left" x={axes?.leftX} y={axes?.leftY} live={live} />
          <Stick label="Right" x={axes?.rightX} y={axes?.rightY} live={live} />
        </div>
        <div className="flex flex-col gap-1.5">
          <AxisBar label="LT" value={axes?.leftTrigger} live={live} />
          <AxisBar label="RT" value={axes?.rightTrigger} live={live} />
        </div>
      </div>
    </section>
  )
}

/** `GamepadPanel` fed from the backend's `/ws/gamepad`. */
export function Gamepad(): React.JSX.Element {
  const { backend, status } = useGamepad()
  return <GamepadPanel data={{ backend, status }} />
}
