import type { Decorator, Meta, StoryObj } from '@storybook/react-vite'
import type { VideoLinkData } from './VideoLink'
import { VideoLinkPanel } from './VideoLink'
import { VideoLinkDetails } from './VideoLinkDetails'
import { Dialog } from '@renderer/components/ui/dialog'
import type {
  VideoLinkStats,
  VideoRadioSample,
  VideoRadioStatus
} from '@renderer/data/telemetryTypes'

/** The bench link as the real NanoBeam reported it, with video playing. */
const bench: VideoLinkStats = {
  frequencyMhz: 5705,
  channelWidthMhz: 20,
  linkUptimeS: 1799,
  base: { signalDbm: -36, noiseDbm: -93, marginDb: 57, cinrDb: 31, txPowerDbm: -4 },
  rover: { signalDbm: -33, noiseDbm: -95, marginDb: 62, cinrDb: 29, txPowerDbm: -4 },
  roverToBase: { throughputMbps: 6.2, capacityMbps: 102.7, mcs: 7, streams: 2, linkScore: 65 },
  baseToRover: { throughputMbps: 0.1, capacityMbps: 129.5, mcs: 8, streams: 2, linkScore: 83 },
  roverRadio: { model: 'Rocket 5AC Lite', cpuPercent: 13.7, temperatureC: 46, uptimeS: 1925 }
}

/** Far out: weak signal, slow rate, video using most of what's left. */
const far: VideoLinkStats = {
  ...bench,
  base: { signalDbm: -78, noiseDbm: -93, marginDb: 15, cinrDb: 14, txPowerDbm: 20 },
  rover: { signalDbm: -81, noiseDbm: -95, marginDb: 14, cinrDb: 12, txPowerDbm: 20 },
  roverToBase: { throughputMbps: 7.8, capacityMbps: 9.4, mcs: 2, streams: 1, linkScore: 31 },
  baseToRover: { throughputMbps: 0.1, capacityMbps: 12.1, mcs: 3, streams: 1, linkScore: 38 }
}

const ok = (link: VideoLinkStats): VideoRadioStatus => ({
  state: 'ok',
  detail: null,
  host: '192.168.1.20',
  ageMs: 700,
  link
})

const end = Date.UTC(2027, 4, 30, 15, 0, 0)

/** A minute every 2 s, easing from `from` to `to` with a little deterministic wobble. */
function history(from: VideoLinkStats, to: VideoLinkStats): VideoRadioSample[] {
  const count = 30
  const mix = (a: number | null, b: number | null, k: number, i: number, wobble: number): number =>
    (a ?? 0) + ((b ?? 0) - (a ?? 0)) * k + Math.sin(i * 0.8) * wobble
  return Array.from({ length: count }, (_, i) => {
    const k = i / (count - 1)
    const atEnd = (e: 'base' | 'rover', n: number): VideoLinkStats['base'] => ({
      ...to[e],
      signalDbm: mix(from[e].signalDbm, to[e].signalDbm, k, i + n, 1.5),
      marginDb: mix(from[e].marginDb, to[e].marginDb, k, i + n, 1.5)
    })
    return {
      receivedAt: end - (count - 1 - i) * 2000,
      status: ok({
        ...to,
        base: atEnd('base', 0),
        rover: atEnd('rover', 3),
        roverToBase: {
          ...to.roverToBase,
          throughputMbps: Math.max(
            0,
            mix(from.roverToBase.throughputMbps, to.roverToBase.throughputMbps, k, i, 0.6)
          ),
          capacityMbps: mix(from.roverToBase.capacityMbps, to.roverToBase.capacityMbps, k, i, 3)
        }
      })
    }
  })
}

/** On the bench, streaming. */
const normal: VideoLinkData = { status: ok(bench), history: history(bench, bench) }

/** Driving out of range: margin falling and video close to the link's capacity. */
const warning: VideoLinkData = { status: ok(far), history: history(bench, far) }

/** The base radio answers but lost the rover radio 9.5 s ago: the last values, dimmed. */
const linkLost: VideoLinkData = {
  status: { state: 'no-link', detail: null, host: '192.168.1.20', ageMs: 900, link: null },
  history: history(bench, far).slice(0, -5),
  lastLink: { link: far, ageMs: 9_500 }
}

/** The base radio's last answer was 9 s ago: its values dimmed and marked stale. */
const stale: VideoLinkData = {
  status: { ...ok(bench), ageMs: 9_000 },
  history: history(bench, bench)
}

/** The base radio rejects the backend's login (wrong password in `.env`). */
const loginFailed: VideoLinkData = {
  status: {
    state: 'login-failed',
    detail: 'the radio rejected the login (HTTP 403)',
    host: '192.168.1.20',
    ageMs: null,
    link: null
  },
  history: []
}

/** No backend connection yet. */
const noData: VideoLinkData = { history: [] }

/** The main screen's left panel. */
const leftPanel: Decorator = (Story) => (
  <div className="w-72 border border-border bg-panel">
    <Story />
  </div>
)

const meta = {
  title: 'Widgets/5 GHz link',
  component: VideoLinkPanel,
  decorators: [leftPanel]
} satisfies Meta<typeof VideoLinkPanel>

export default meta
type Story = StoryObj<typeof meta>

export const Normal: Story = { args: { data: normal } }
export const Warning: Story = { args: { data: warning } }
export const LinkLost: Story = { args: { data: linkLost } }
export const Stale: Story = { args: { data: stale } }
export const LoginFailed: Story = { args: { data: loginFailed } }
export const NoData: Story = { args: { data: noData } }

/** The DETAILS modal, open. */
export const DetailsNormal: Story = {
  args: { data: normal },
  render: (args) => (
    <Dialog open>
      <VideoLinkDetails data={args.data} />
    </Dialog>
  )
}
export const DetailsLoginFailed: Story = {
  args: { data: loginFailed },
  render: (args) => (
    <Dialog open>
      <VideoLinkDetails data={args.data} />
    </Dialog>
  )
}
