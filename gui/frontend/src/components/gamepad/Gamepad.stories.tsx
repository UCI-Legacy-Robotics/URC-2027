import type { Decorator, Meta, StoryObj } from '@storybook/react-vite'
import { Dialog } from '@renderer/components/ui/dialog'
import type { GamepadAxes, GamepadButtons, GamepadStatus } from '@renderer/data/telemetryTypes'
import type { GamepadData } from './Gamepad'
import { GamepadPanel } from './Gamepad'
import { GamepadDetails } from './GamepadDetails'

const released: GamepadButtons = {
  a: false,
  b: false,
  x: false,
  y: false,
  lb: false,
  rb: false,
  view: false,
  menu: false,
  xbox: false,
  leftStick: false,
  rightStick: false,
  dpadUp: false,
  dpadDown: false,
  dpadLeft: false,
  dpadRight: false
}

const connected = (
  deadman: boolean,
  axes: GamepadAxes,
  buttons: Partial<GamepadButtons> = {}
): GamepadStatus => ({
  connected: true,
  name: 'Microsoft X-Box One pad (Firmware 2015)',
  deadman,
  axes,
  buttons: { ...released, ...buttons }
})

/** Driving forward and turning right with the deadman held. */
const driveEnabled: GamepadData = {
  backend: 'up',
  status: connected(
    true,
    { leftX: 0, leftY: 0.62, rightX: 0.35, rightY: 0, leftTrigger: 0.84, rightTrigger: 0 },
    { a: true }
  )
}

/** Sticks moved but the deadman released: the rover gets zeros. */
const holdLt: GamepadData = {
  backend: 'up',
  status: connected(false, {
    leftX: -0.2,
    leftY: 0.8,
    rightX: 0,
    rightY: 0,
    leftTrigger: 0.12,
    rightTrigger: 0
  })
}

/** The backend is up but no controller is plugged into the base laptop. */
const noController: GamepadData = {
  backend: 'up',
  status: { connected: false, name: null, deadman: false, axes: null, buttons: null }
}

/** The backend isn't answering. */
const backendDown: GamepadData = { backend: 'down' }

/** The WebSocket hasn't opened yet. */
const missingData: GamepadData = { backend: 'unknown' }

/** The main screen's right panel. */
const rightPanel: Decorator = (Story) => (
  <div className="w-80 border border-border bg-panel">
    <Story />
  </div>
)

const meta = {
  title: 'Widgets/Gamepad',
  component: GamepadPanel,
  decorators: [rightPanel]
} satisfies Meta<typeof GamepadPanel>

export default meta
type Story = StoryObj<typeof meta>

export const DriveEnabled: Story = { args: { data: driveEnabled } }
export const HoldLt: Story = { args: { data: holdLt } }
export const NoController: Story = { args: { data: noController } }
export const BackendDown: Story = { args: { data: backendDown } }
export const MissingData: Story = { args: { data: missingData } }

/** The DETAILS modal, open. */
function OpenDetails({ data }: { data: GamepadData }): React.JSX.Element {
  return (
    <Dialog open>
      <GamepadDetails data={data} />
    </Dialog>
  )
}

export const DetailsDriveEnabled: Story = {
  args: { data: driveEnabled },
  render: (args) => <OpenDetails data={args.data!} />
}
export const DetailsNoController: Story = {
  args: { data: noController },
  render: (args) => <OpenDetails data={args.data!} />
}
