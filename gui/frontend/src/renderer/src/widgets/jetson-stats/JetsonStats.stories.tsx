import type { Decorator, Meta, StoryObj } from '@storybook/react-vite'
import { Dialog } from '@renderer/components/ui/dialog'
import type { JetsonStatsData } from './data'
import * as fixtures from './fixtures'
import { JetsonDetails } from './JetsonDetails'
import { JetsonStatsPanel } from './JetsonStats'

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

export const Normal: Story = { args: { data: fixtures.normal } }
export const Warning: Story = { args: { data: fixtures.warning } }
export const LinkLost: Story = { args: { data: fixtures.linkLost } }
export const MissingData: Story = { args: { data: fixtures.missingData } }
export const PartialData: Story = { args: { data: fixtures.partialData } }

/** The DETAILS modal, open. */
function OpenDetails({ data }: { data: JetsonStatsData }): React.JSX.Element {
  return (
    <Dialog open>
      <JetsonDetails data={data} />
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
export const DetailsMissingData: Story = {
  args: { data: fixtures.missingData },
  render: (args) => <OpenDetails data={args.data!} />
}
