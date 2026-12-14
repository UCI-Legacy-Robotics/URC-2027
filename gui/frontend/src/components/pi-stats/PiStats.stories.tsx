import type { Decorator, Meta, StoryObj } from '@storybook/react-vite'
import { Dialog } from '@renderer/components/ui/dialog'
import type { PiSample, PiStats, PiThrottleFlags } from '@renderer/data/telemetryTypes'
import type { PiData, PiStatsData } from './PiStats'
import { PiDetails } from './PiDetails'
import { PiStatsPanel } from './PiStats'

const clear: PiThrottleFlags = {
  underVoltage: false,
  freqCapped: false,
  throttled: false,
  softTempLimit: false
}

/** An idle 8 GB Pi 4 on Ubuntu 24.04, no swap. Values from the real telemetry Pi. */
const telemIdle: PiStats = {
  pi: 'telem',
  cpuPercent: 1,
  cpuCorePercent: [0, 1, 2, 3],
  cpuFreqMHz: 600,
  ramUsedMiB: 681,
  ramTotalMiB: 7802,
  swapUsedMiB: 0,
  swapTotalMiB: 0,
  cpuTempC: 43.82,
  coreVolts: 0.914,
  throttle: { now: clear, sinceBoot: clear },
  diskUsedMiB: 6126,
  diskTotalMiB: 59362,
  uptimeS: 3939
}

/** The CAN Pi running ros2_control: some load, clock up. */
const canBusy: PiStats = {
  ...telemIdle,
  pi: 'can',
  cpuPercent: 24,
  cpuCorePercent: [31, 18, 27, 20],
  cpuFreqMHz: 1500,
  ramUsedMiB: 1950,
  cpuTempC: 56.4,
  coreVolts: 0.861,
  uptimeS: 5120
}

/** The battery sagging under drive load: under-voltage now, so the Pi has capped its clock. */
const sagging: PiStats = {
  ...canBusy,
  cpuFreqMHz: 600,
  throttle: {
    now: { ...clear, underVoltage: true, freqCapped: true },
    sinceBoot: { ...clear, underVoltage: true, freqCapped: true }
  }
}

/** Hot in the sun: soft temperature limit and throttled now. */
const hot: PiStats = {
  ...canBusy,
  cpuPercent: 88,
  cpuCorePercent: [92, 85, 90, 84],
  cpuFreqMHz: 1000,
  cpuTempC: 81.3,
  throttle: {
    now: { ...clear, throttled: true, softTempLimit: true },
    sinceBoot: { ...clear, throttled: true, softTempLimit: true }
  }
}

/** Under-voltage happened earlier and recovered: only the since-boot bits are set. */
const recovered: PiStats = {
  ...telemIdle,
  throttle: { now: clear, sinceBoot: { ...clear, underVoltage: true, freqCapped: true } }
}

const end = Date.UTC(2027, 4, 30, 15, 0, 0)

/** A minute at 1 Hz, easing from `from` to `to` with a little deterministic wobble. */
function history(from: PiStats, to: PiStats): PiSample[] {
  const count = 60
  const mix = (a: number | null, b: number | null, k: number, i: number): number | null =>
    a === null || b === null
      ? null
      : Math.max(
          0,
          a + (b - a) * k + Math.sin(i * 0.7) * (b - a === 0 ? 1 : 0.03 * Math.abs(b - a))
        )
  return Array.from({ length: count }, (_, i) => {
    const k = i / (count - 1)
    return {
      receivedAt: end - (count - 1 - i) * 1000,
      stats: {
        ...to,
        cpuPercent: mix(from.cpuPercent, to.cpuPercent, k, i),
        cpuTempC: mix(from.cpuTempC, to.cpuTempC, k, i + 3),
        cpuFreqMHz: i < count / 2 ? from.cpuFreqMHz : to.cpuFreqMHz
      }
    }
  })
}

function live(stats: PiStats, from: PiStats = stats): PiData {
  return { stats, ageMs: 300, link: 'ok', history: history(from, stats) }
}

/** Both Pis healthy: the telemetry Pi idle, the CAN Pi working. */
const normal: PiStatsData = { telem: live(telemIdle), can: live(canBusy) }

/** The CAN Pi browning out under drive load: red pill, clock amber. */
const underVoltage: PiStatsData = { telem: live(telemIdle), can: live(sagging, canBusy) }

/** The CAN Pi hot and throttling: amber pill, temperature red, clock amber. */
const throttled: PiStatsData = { telem: live(telemIdle), can: live(hot, canBusy) }

/** The telemetry Pi had under-voltage earlier; it's fine now. */
const sinceBoot: PiStatsData = { telem: live(recovered), can: live(canBusy) }

/** The telemetry link dropped 14 s ago: both Pis' last values, dimmed and marked stale. */
const linkLost: PiStatsData = {
  telem: { ...live(telemIdle), ageMs: 14_000, link: 'lost' },
  can: { ...live(canBusy), ageMs: 14_000, link: 'lost' }
}

/** The CAN Pi isn't sending: off, or pi_stats not running there. */
const canMissing: PiStatsData = { telem: live(telemIdle), can: { history: [] } }

/** vcgencmd isn't installed on the telemetry Pi: no core voltage or throttle flags. */
const noVcgencmd: PiStatsData = {
  telem: live({ ...telemIdle, coreVolts: null, throttle: null }),
  can: live(canBusy)
}

/** The main screen's left panel. */
const leftPanel: Decorator = (Story) => (
  <div className="w-72 border border-border bg-panel">
    <Story />
  </div>
)

const meta = {
  title: 'Widgets/Pi stats',
  component: PiStatsPanel,
  decorators: [leftPanel]
} satisfies Meta<typeof PiStatsPanel>

export default meta
type Story = StoryObj<typeof meta>

export const Normal: Story = { args: { data: normal } }
export const UnderVoltage: Story = { args: { data: underVoltage } }
export const Throttled: Story = { args: { data: throttled } }
export const SinceBoot: Story = { args: { data: sinceBoot } }
export const LinkLost: Story = { args: { data: linkLost } }
export const CanPiMissing: Story = { args: { data: canMissing } }
export const NoVcgencmd: Story = { args: { data: noVcgencmd } }

/** The CAN Pi's DETAILS modal, open. */
function OpenDetails({ data }: { data: PiStatsData }): React.JSX.Element {
  return (
    <Dialog open>
      <PiDetails pi="can" data={data.can} />
    </Dialog>
  )
}

export const DetailsNormal: Story = {
  args: { data: normal },
  render: (args) => <OpenDetails data={args.data!} />
}
export const DetailsUnderVoltage: Story = {
  args: { data: underVoltage },
  render: (args) => <OpenDetails data={args.data!} />
}
export const DetailsThrottled: Story = {
  args: { data: throttled },
  render: (args) => <OpenDetails data={args.data!} />
}
export const DetailsMissing: Story = {
  args: { data: canMissing },
  render: (args) => <OpenDetails data={args.data!} />
}
