import type { Decorator, Meta, StoryObj } from '@storybook/react-vite'
import { Dialog } from '@renderer/components/ui/dialog'
import type { TelemetryLinkData } from './data'
import * as fixtures from './fixtures'
import { LinkDetails } from './LinkDetails'
import { TelemetryLinkPanel } from './TelemetryLink'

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

export const Normal: Story = { args: { data: fixtures.normal } }
export const Warning: Story = { args: { data: fixtures.warning } }
export const LinkLost: Story = { args: { data: fixtures.linkLost } }
export const NoRadioStatus: Story = { args: { data: fixtures.noRadioStatus } }
export const MissingData: Story = { args: { data: fixtures.missingData } }

/** The DETAILS modal, open. */
function OpenDetails({ data }: { data: TelemetryLinkData }): React.JSX.Element {
  return (
    <Dialog open>
      <LinkDetails data={data} />
    </Dialog>
  )
}

export const DetailsNormal: Story = {
  args: { data: fixtures.normal },
  render: (args) => <OpenDetails data={args.data!} />
}
export const DetailsWarning: Story = {
  args: { data: fixtures.warning },
  render: (args) => <OpenDetails data={args.data!} />
}
export const DetailsLinkLost: Story = {
  args: { data: fixtures.linkLost },
  render: (args) => <OpenDetails data={args.data!} />
}
export const DetailsNoRadioStatus: Story = {
  args: { data: fixtures.noRadioStatus },
  render: (args) => <OpenDetails data={args.data!} />
}
