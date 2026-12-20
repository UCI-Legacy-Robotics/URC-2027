import type { Decorator, Meta, StoryObj } from '@storybook/react-vite'
import { LinkStatusPills, type LinkStatusData } from './LinkStatus'

/** Both links healthy. */
const normal: LinkStatusData = {
  telemetry: { state: 'ok', lastSeenMs: 120, rssiDbm: -72 },
  video: { state: 'ok', lastSeenMs: 40 }
}

/** Telemetry is late and weak; video still fine. */
const warning: LinkStatusData = {
  telemetry: { state: 'degraded', lastSeenMs: 1800, rssiDbm: -101 },
  video: { state: 'ok', lastSeenMs: 60 }
}

/** Both links dropped, e.g. the rover drove out of line of sight. */
const linkLost: LinkStatusData = {
  telemetry: { state: 'lost', lastSeenMs: 14_000, rssiDbm: -118 },
  video: { state: 'lost', lastSeenMs: 9_500 }
}

/** Both links dropped long ago: ages switch to minutes past 60 s. */
const longLost: LinkStatusData = {
  telemetry: { state: 'lost', lastSeenMs: 185_000 },
  video: { state: 'lost', lastSeenMs: 3_900_000 }
}

/** The GUI lost its connection to the backend, so it knows nothing about the links. */
const backendDown: LinkStatusData = { backend: 'down' }

/** Nothing heard yet: right after startup, before the radios connect. */
const missingData: LinkStatusData = {}

/** The top bar. */
const topBar: Decorator = (Story) => (
  <div className="flex h-9 items-center border border-border bg-panel px-3">
    <Story />
  </div>
)

const meta = {
  title: 'Widgets/Link status',
  component: LinkStatusPills,
  decorators: [topBar]
} satisfies Meta<typeof LinkStatusPills>

export default meta
type Story = StoryObj<typeof meta>

export const Normal: Story = { args: { data: normal } }
export const Warning: Story = { args: { data: warning } }
export const LinkLost: Story = { args: { data: linkLost } }
export const MissingData: Story = { args: { data: missingData } }
export const LongLost: Story = { args: { data: longLost } }
export const BackendDown: Story = { args: { data: backendDown } }
