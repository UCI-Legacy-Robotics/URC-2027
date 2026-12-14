import type { Decorator, Meta, StoryObj } from '@storybook/react-vite'
import { Dialog } from '@renderer/components/ui/dialog'
import type { TelemetryLinkData } from './TelemetryLink'
import { LinkDetails } from './LinkDetails'
import { TelemetryLinkPanel } from './TelemetryLink'
import type { LinkSample, RadioStatus, TelemetryLinkStatus } from '@renderer/data/telemetryTypes'

const goodRadio: RadioStatus = {
  ageMs: 400,
  local: { rssiDbm: -69, noiseDbm: -103, marginDb: 34 },
  remote: { rssiDbm: -72, noiseDbm: -104, marginDb: 32 },
  txBufferPercent: 4,
  rxErrors: 3,
  corrected: 41
}

const good: TelemetryLinkStatus = {
  state: 'ok',
  lastSeenMs: 320,
  lossPercent: 0,
  messagesPerSecond: 1,
  bytesPerSecond: 68,
  radio: goodRadio
}

/** Near the edge of range: weak signal, some loss, the buffer filling. */
const weak: TelemetryLinkStatus = {
  state: 'degraded',
  lastSeenMs: 1900,
  lossPercent: 14.3,
  messagesPerSecond: 0.8,
  bytesPerSecond: 54,
  radio: {
    ageMs: 600,
    local: { rssiDbm: -96, noiseDbm: -104, marginDb: 8 },
    remote: { rssiDbm: -93, noiseDbm: -105, marginDb: 12 },
    txBufferPercent: 63,
    rxErrors: 182,
    corrected: 920
  }
}

const end = Date.UTC(2027, 4, 30, 15, 0, 0)

/** A minute at 1 Hz, easing from `from` to `to` with a little deterministic wobble. */
function history(from: TelemetryLinkStatus, to: TelemetryLinkStatus): LinkSample[] {
  const count = 60
  const mix = (a: number | null, b: number | null, k: number, i: number, wobble: number): number =>
    (a ?? 0) + ((b ?? 0) - (a ?? 0)) * k + Math.sin(i * 0.9) * wobble
  return Array.from({ length: count }, (_, i) => {
    const k = i / (count - 1)
    const a = from.radio!
    const b = to.radio!
    return {
      receivedAt: end - (count - 1 - i) * 1000,
      status: {
        ...to,
        lossPercent: Math.max(0, mix(from.lossPercent ?? 0, to.lossPercent ?? 0, k, i, 1)),
        radio: {
          ...b,
          local: {
            rssiDbm: mix(a.local.rssiDbm, b.local.rssiDbm, k, i, 1.5),
            noiseDbm: b.local.noiseDbm,
            marginDb: mix(a.local.marginDb, b.local.marginDb, k, i, 1.5)
          },
          remote: {
            rssiDbm: mix(a.remote.rssiDbm, b.remote.rssiDbm, k, i + 3, 1.5),
            noiseDbm: b.remote.noiseDbm,
            marginDb: mix(a.remote.marginDb, b.remote.marginDb, k, i + 3, 1.5)
          },
          txBufferPercent: Math.max(0, mix(a.txBufferPercent, b.txBufferPercent, k, i, 2))
        }
      }
    }
  })
}

/** Close range, clean link. */
const normal: TelemetryLinkData = { status: good, history: history(good, good) }

/** Driving out of range: margin and signal dropping, loss and buffer rising. */
const warning: TelemetryLinkData = { status: weak, history: history(good, weak) }

/** Nothing from the rover for 14 s; the base radio still reports, having lost the rover's. */
const linkLost: TelemetryLinkData = {
  status: {
    state: 'lost',
    lastSeenMs: 14_000,
    lossPercent: null,
    messagesPerSecond: 0,
    bytesPerSecond: 0,
    radio: {
      ...weak.radio!,
      local: { rssiDbm: -117, noiseDbm: -104, marginDb: -13 },
      remote: { rssiDbm: -127, noiseDbm: -127, marginDb: 0 },
      txBufferPercent: 100
    }
  },
  history: history(good, weak).slice(0, -14)
}

/** Over UDP or with the radio's MAVLink framing off: no RADIO_STATUS, only our own numbers. */
const noRadioStatus: TelemetryLinkData = {
  status: { ...good, radio: null },
  history: history(good, good).map((sample) => ({
    ...sample,
    status: { ...sample.status, radio: null }
  }))
}

/** No backend connection yet. */
const missingData: TelemetryLinkData = { history: [] }

/** The main screen's left panel. */
const leftPanel: Decorator = (Story) => (
  <div className="w-72 border border-border bg-panel">
    <Story />
  </div>
)

const meta = {
  title: 'Widgets/Telemetry link',
  component: TelemetryLinkPanel,
  decorators: [leftPanel]
} satisfies Meta<typeof TelemetryLinkPanel>

export default meta
type Story = StoryObj<typeof meta>

export const Normal: Story = { args: { data: normal } }
export const Warning: Story = { args: { data: warning } }
export const LinkLost: Story = { args: { data: linkLost } }
export const NoRadioStatus: Story = { args: { data: noRadioStatus } }
export const MissingData: Story = { args: { data: missingData } }

/** The DETAILS modal, open. */
function OpenDetails({ data }: { data: TelemetryLinkData }): React.JSX.Element {
  return (
    <Dialog open>
      <LinkDetails data={data} />
    </Dialog>
  )
}

export const DetailsNormal: Story = {
  args: { data: normal },
  render: (args) => <OpenDetails data={args.data!} />
}
export const DetailsWarning: Story = {
  args: { data: warning },
  render: (args) => <OpenDetails data={args.data!} />
}
export const DetailsLinkLost: Story = {
  args: { data: linkLost },
  render: (args) => <OpenDetails data={args.data!} />
}
export const DetailsNoRadioStatus: Story = {
  args: { data: noRadioStatus },
  render: (args) => <OpenDetails data={args.data!} />
}
