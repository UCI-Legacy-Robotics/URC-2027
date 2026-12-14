import type { Decorator, Meta, StoryObj } from '@storybook/react-vite'
import { Dialog } from '@renderer/components/ui/dialog'
import type { JetsonStatsData } from './JetsonStats'
import { JetsonDetails } from './JetsonDetails'
import { JetsonStatsPanel } from './JetsonStats'
import type { JetsonSample, JetsonStats } from '@renderer/data/telemetryTypes'

/** An idle Orin Nano Super: 6 cores, no swap, MAXN_SUPER. Values from the real rover. */
const idle: JetsonStats = {
  cpuPercent: 3,
  cpuCorePercent: [2, 0, 4, 2, 4, 4, null, null],
  gpuPercent: 0,
  ramUsedMiB: 1382,
  ramTotalMiB: 7421,
  swapUsedMiB: 0,
  swapTotalMiB: 0,
  cpuTempC: 48.09,
  gpuTempC: 48.81,
  tjTempC: 48.66,
  powerW: 6.72,
  fanPercent: 28,
  diskUsedMiB: 33129,
  diskTotalMiB: 936290,
  nvpmodel: 'MAXN_SUPER',
  jetsonClocks: true,
  uptimeS: 701
}

/** Running hot: autonomy stack and detection loaded, close to throttling. */
const hot: JetsonStats = {
  ...idle,
  cpuPercent: 94,
  cpuCorePercent: [97, 92, 95, 90, 96, 94, null, null],
  gpuPercent: 99,
  ramUsedMiB: 6950,
  cpuTempC: 86.2,
  gpuTempC: 88.4,
  tjTempC: 89.1,
  powerW: 21.4,
  fanPercent: 100,
  uptimeS: 5432
}

const end = Date.UTC(2027, 4, 30, 15, 0, 0)

/** A minute at 1 Hz, easing from `from` to `to` with a little deterministic wobble. */
function history(from: JetsonStats, to: JetsonStats): JetsonSample[] {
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
        gpuPercent: mix(from.gpuPercent, to.gpuPercent, k, i + 2),
        ramUsedMiB: mix(from.ramUsedMiB, to.ramUsedMiB, k, i + 4) ?? to.ramUsedMiB,
        tjTempC: mix(from.tjTempC, to.tjTempC, k, i + 6),
        powerW: mix(from.powerW, to.powerW, k, i + 8)
      }
    }
  })
}

/** Idle and healthy. */
const normal: JetsonStatsData = {
  stats: idle,
  ageMs: 300,
  link: 'ok',
  history: history(idle, idle)
}

/** Loaded and near thermal throttling: high load, TJ amber, RAM above 90 %. */
const warning: JetsonStatsData = {
  stats: hot,
  ageMs: 400,
  link: 'ok',
  history: history(idle, hot)
}

/** The telemetry link dropped 14 s ago: the last values, dimmed and marked stale. */
const linkLost: JetsonStatsData = {
  stats: idle,
  ageMs: 14_000,
  link: 'lost',
  history: history(idle, idle).slice(0, -14)
}

/** Nothing from the rover yet. */
const missingData: JetsonStatsData = { history: [] }

/** Some sensors not reported: no GPU load, no junction temperature, no power reading. */
const partialData: JetsonStatsData = {
  stats: { ...idle, gpuPercent: null, tjTempC: null, powerW: null, fanPercent: null },
  ageMs: 300,
  link: 'ok',
  history: history(idle, idle).map((sample) => ({
    ...sample,
    stats: { ...sample.stats, gpuPercent: null, tjTempC: null, powerW: null }
  }))
}

/** The main screen's left panel. */
const leftPanel: Decorator = (Story) => (
  <div className="w-72 border border-border bg-panel">
    <Story />
  </div>
)

const meta = {
  title: 'Widgets/Jetson stats',
  component: JetsonStatsPanel,
  decorators: [leftPanel]
} satisfies Meta<typeof JetsonStatsPanel>

export default meta
type Story = StoryObj<typeof meta>

export const Normal: Story = { args: { data: normal } }
export const Warning: Story = { args: { data: warning } }
export const LinkLost: Story = { args: { data: linkLost } }
export const MissingData: Story = { args: { data: missingData } }
export const PartialData: Story = { args: { data: partialData } }

/** The DETAILS modal, open. */
function OpenDetails({ data }: { data: JetsonStatsData }): React.JSX.Element {
  return (
    <Dialog open>
      <JetsonDetails data={data} />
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
export const DetailsMissingData: Story = {
  args: { data: missingData },
  render: (args) => <OpenDetails data={args.data!} />
}
