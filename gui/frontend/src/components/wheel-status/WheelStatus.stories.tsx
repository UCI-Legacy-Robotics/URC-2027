import type { Decorator, Meta, StoryObj } from '@storybook/react-vite'
import { Dialog } from '@renderer/components/ui/dialog'
import type { Wheel, WheelName } from '@renderer/data/telemetryTypes'
import type { WheelStatusData } from './WheelStatus'
import { WheelDetails } from './WheelDetails'
import { WheelStatusPanel } from './WheelStatus'

const names: WheelName[] = [
  'leftFront',
  'rightFront',
  'leftMiddle',
  'rightMiddle',
  'leftBack',
  'rightBack'
]

/** Driving straight at about 0.8 m/s on flat ground. */
function driving(name: WheelName, i: number): Wheel {
  return {
    wheel: name,
    reporting: true,
    velocityRadS: 7.0 + (i % 3) * 0.05,
    currentA: 3.1 + i * 0.1,
    tempC: 34 + i,
    motorState: 'enabled',
    controlMode: 'velocity',
    canState: 'normal',
    errors: [],
    warnings: []
  }
}

const silent = (name: WheelName): Wheel => ({
  wheel: name,
  reporting: false,
  velocityRadS: null,
  currentA: null,
  tempC: null,
  motorState: null,
  controlMode: null,
  canState: null,
  errors: null,
  warnings: null
})

const allDriving = names.map(driving)

function live(wheels: Wheel[]): WheelStatusData {
  return { wheels, ageMs: 120, link: 'ok' }
}

/** Every wheel enabled and driving. */
const normal = live(allDriving)

/** Parked: controllers enabled but idle, which isn't worth a warning. */
const parked = live(
  allDriving.map((wheel) => ({
    ...wheel,
    velocityRadS: 0,
    currentA: 0.1,
    warnings: ['idle' as const]
  }))
)

/** Climbing: the right middle wheel is over current and warm. */
const warning = live(
  allDriving.map((wheel) =>
    wheel.wheel === 'rightMiddle'
      ? { ...wheel, currentA: 14.2, tempC: 61, warnings: ['overCurrent' as const, 'temp' as const] }
      : wheel
  )
)

/** The right back controller faulted on a motor error and its CAN is slow on the left middle. */
const fault = live(
  allDriving.map((wheel) => {
    if (wheel.wheel === 'rightBack') {
      return {
        ...wheel,
        velocityRadS: 0,
        currentA: 0,
        motorState: 'fault' as const,
        errors: ['motor' as const, 'motorCurrent' as const]
      }
    }
    if (wheel.wheel === 'leftMiddle') return { ...wheel, canState: 'softBlock' as const }
    return wheel
  })
)

/** E-stop pressed: every controller reports it. */
const estop = live(
  allDriving.map((wheel) => ({
    ...wheel,
    velocityRadS: 0,
    currentA: 0,
    motorState: 'estop' as const,
    errors: ['estop' as const]
  }))
)

/** The left front controller stopped answering: the rover sends it as all invalid. */
const oneSilent = live(
  allDriving.map((wheel) => (wheel.wheel === 'leftFront' ? silent('leftFront') : wheel))
)

/** The telemetry link dropped 9 s ago: the last values, dimmed and marked stale. */
const linkLost: WheelStatusData = { wheels: allDriving, ageMs: 9_000, link: 'lost' }

/** Drive isn't running: no WHEEL_STATUS has arrived. */
const missing: WheelStatusData = { link: 'ok' }

/** The main screen's right panel. */
const rightPanel: Decorator = (Story) => (
  <div className="w-80 border border-border bg-panel">
    <Story />
  </div>
)

const meta = {
  title: 'Widgets/Wheel status',
  component: WheelStatusPanel,
  decorators: [rightPanel]
} satisfies Meta<typeof WheelStatusPanel>

export default meta
type Story = StoryObj<typeof meta>

export const Normal: Story = { args: { data: normal } }
export const Parked: Story = { args: { data: parked } }
export const Warning: Story = { args: { data: warning } }
export const Fault: Story = { args: { data: fault } }
export const Estop: Story = { args: { data: estop } }
export const WheelSilent: Story = { args: { data: oneSilent } }
export const LinkLost: Story = { args: { data: linkLost } }
export const Missing: Story = { args: { data: missing } }

/** One wheel's details modal, open. */
function OpenDetails({
  data,
  name
}: {
  data: WheelStatusData
  name: WheelName
}): React.JSX.Element {
  return (
    <Dialog open>
      <WheelDetails
        name={name}
        wheel={data.wheels?.find((wheel) => wheel.wheel === name)}
        stale={false}
        ageMs={data.ageMs}
      />
    </Dialog>
  )
}

export const DetailsNormal: Story = {
  args: { data: normal },
  render: (args) => <OpenDetails data={args.data!} name="leftFront" />
}
export const DetailsWarning: Story = {
  args: { data: warning },
  render: (args) => <OpenDetails data={args.data!} name="rightMiddle" />
}
export const DetailsFault: Story = {
  args: { data: fault },
  render: (args) => <OpenDetails data={args.data!} name="rightBack" />
}
export const DetailsSilent: Story = {
  args: { data: oneSilent },
  render: (args) => <OpenDetails data={args.data!} name="leftFront" />
}
