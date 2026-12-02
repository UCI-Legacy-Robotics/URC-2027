import type { Meta, StoryObj } from '@storybook/react-vite'
import { MissionTimer } from './MissionTimer'
import { missionTimerFixtures } from './fixtures'

const meta = {
  title: 'Widgets/MissionTimer',
  component: MissionTimer
} satisfies Meta<typeof MissionTimer>

export default meta
type Story = StoryObj<typeof meta>

export const Idle: Story = {
  args: { data: missionTimerFixtures.idle }
}

export const RunningScience: Story = {
  args: { data: missionTimerFixtures.runningScience }
}

export const PausedDelivery: Story = {
  args: { data: missionTimerFixtures.pausedDelivery }
}

export const ExpiredAutonomousNavigation: Story = {
  args: { data: missionTimerFixtures.expiredAutonomousNavigation }
}

export const MissingData: Story = {
  args: { data: missionTimerFixtures.missingTimerData }
}
