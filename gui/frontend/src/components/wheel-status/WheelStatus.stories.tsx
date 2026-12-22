import type { Decorator, Meta, StoryObj } from '@storybook/react-vite'
import type { Wheel, WheelName, WheelSample } from '@renderer/data/telemetryTypes'
import { updateWheelLog, type WheelLogEntry } from '@renderer/data/wheelLog'
import type { WheelStatusData } from './WheelStatus'
import { WheelStatusPanel } from './WheelStatus'
import { statusFreshness } from './format'
import { WheelDetails } from './WheelDetails'
import { Dialog } from '@renderer/components/ui/dialog'

const names: WheelName[] = [
  'leftFront',
  'rightFront',
  'leftMiddle',
  'rightMiddle',
  'leftBack',
  'rightBack'
]

/** The backend's ground speed for a wheel turning at `revS`, at its 0.115 m wheel radius. */
const speedMS = (revS: number): number => revS * 2 * Math.PI * 0.115

/** A wheel turning at `revS`, with the ground speed the backend would send for it. */
const turning = (wheel: Wheel, revS: number): Wheel => ({
  ...wheel,
  velocityRevS: revS,
  speedMS: speedMS(revS)
})

/** Driving straight at about 0.8 m/s on flat ground. */
function driving(name: WheelName, i: number): Wheel {
  const revS = 1.11 + (i % 3) * 0.01
  return {
    wheel: name,
    reporting: true,
    positionRev: 42.5 + i * 0.3,
    velocityRevS: revS,
    speedMS: speedMS(revS),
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
  positionRev: null,
  velocityRevS: null,
  speedMS: null,
  currentA: null,
  tempC: null,
  motorState: null,
  controlMode: null,
  canState: null,
  errors: null,
  warnings: null
})

const allDriving = names.map(driving)

const end = Date.UTC(2027, 4, 30, 15, 0, 0)

/**
 * A minute at 5 Hz: parked and idle for the first 10 s, then speeding up to `wheels` and their
 * flags over 10 s with a little deterministic wobble, temperature rising slowly toward its final
 * value.
 */
function history(wheels: Wheel[]): WheelSample[] {
  const count = 300
  const wobble = (i: number, w: number): number => Math.sin(i * 0.37 + w) * 0.04
  return Array.from({ length: count }, (_, i) => {
    const t = i / 5
    const k = Math.min(1, Math.max(0, (t - 10) / 10))
    return {
      receivedAt: end - (count - 1 - i) * 200,
      status: {
        wheels: wheels.map((wheel, w) => ({
          ...(wheel.velocityRevS === null
            ? wheel
            : turning(wheel, wheel.velocityRevS * k * (1 + wobble(i, w)))),
          currentA:
            wheel.currentA === null
              ? null
              : 0.1 + (wheel.currentA - 0.1) * k * (1 + 2 * wobble(i, w + 1)),
          tempC: wheel.tempC === null ? null : wheel.tempC - 6 * (1 - i / (count - 1)),
          ...(t < 10 && wheel.reporting && { errors: [], warnings: ['idle' as const] })
        }))
      }
    }
  })
}

/** The log the store would have built from `samples`. */
function logOf(samples: WheelSample[]): WheelLogEntry[] {
  return samples.reduce<WheelLogEntry[]>(
    (log, sample) => updateWheelLog(log, sample.status, sample.receivedAt),
    []
  )
}

function live(wheels: Wheel[]): WheelStatusData {
  const samples = history(wheels)
  return { wheels, ageMs: 120, link: 'ok', history: samples, log: logOf(samples) }
}

/** Every wheel enabled and driving. */
const normal = live(allDriving)

/** Parked: controllers enabled but idle, which the tiles don't flag but the modal lists. */
const parked = live(
  allDriving.map((wheel) => ({
    ...turning(wheel, 0),
    currentA: 0.1,
    warnings: ['idle' as const]
  }))
)

/** Backing up at about 0.4 m/s. */
const reversing = live(allDriving.map((wheel) => ({ ...turning(wheel, -0.55), currentA: 1.8 })))

/** Climbing: the right middle wheel is over current and warm. */
const warning = live(
  allDriving.map((wheel) =>
    wheel.wheel === 'rightMiddle'
      ? { ...wheel, currentA: 14.2, tempC: 61, warnings: ['overCurrent' as const, 'temp' as const] }
      : wheel
  )
)

/**
 * The right back controller faulted on a motor error, the right front one stopped answering on
 * CAN (hard block), and no drive command reached the left middle one in time (soft block).
 */
const fault = live(
  allDriving.map((wheel) => {
    if (wheel.wheel === 'rightBack') {
      return {
        ...turning(wheel, 0),
        currentA: 0,
        motorState: 'fault' as const,
        errors: ['motor' as const, 'motorCurrent' as const]
      }
    }
    if (wheel.wheel === 'rightFront') {
      return { ...turning(wheel, 0), currentA: 0, canState: 'hardBlock' as const }
    }
    if (wheel.wheel === 'leftMiddle') return { ...wheel, canState: 'softBlock' as const }
    return wheel
  })
)

/** E-stop pressed: every controller reports it. */
const estop = live(
  allDriving.map((wheel) => ({
    ...turning(wheel, 0),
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
const linkLost: WheelStatusData = { ...live(allDriving), ageMs: 9_000, link: 'lost' }

/** Drive isn't running: no WHEEL_STATUS has arrived. */
const noData: WheelStatusData = { link: 'ok', history: [], log: [] }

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
export const Reversing: Story = { args: { data: reversing } }
export const Warning: Story = { args: { data: warning } }
export const Fault: Story = { args: { data: fault } }
export const Estop: Story = { args: { data: estop } }
export const WheelSilent: Story = { args: { data: oneSilent } }
export const LinkLost: Story = { args: { data: linkLost } }
export const NoData: Story = { args: { data: noData } }

/** One wheel's modal, open, as clicking its tile shows it. */
function OpenWheel({ data, name }: { data: WheelStatusData; name: WheelName }): React.JSX.Element {
  return (
    <Dialog open>
      <WheelDetails
        name={name}
        wheel={data.wheels?.find((wheel) => wheel.wheel === name)}
        freshness={statusFreshness(data)}
        ageMs={data.ageMs}
        history={data.history}
        log={data.log}
      />
    </Dialog>
  )
}

export const DetailsNormal: Story = {
  args: { data: normal },
  render: (args) => <OpenWheel data={args.data!} name="leftFront" />
}
/** The faulted back-right wheel, with its errors in the log. */
export const DetailsFault: Story = {
  args: { data: fault },
  render: (args) => <OpenWheel data={args.data!} name="rightBack" />
}
