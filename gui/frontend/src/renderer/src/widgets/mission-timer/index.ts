import { defineWidget } from '@renderer/app/registry'
import type { MissionTimerData } from './data'
import { missionTimerFixtures } from './fixtures'
import { MissionTimer } from './MissionTimer'

export default defineWidget<MissionTimerData>({
  id: 'mission-timer',
  title: 'MissionTimer',
  area: 'top-bar', // top-bar widgets show on every screen
  order: 1,
  component: MissionTimer,
  // Fixture data until the backend exists; then this reads the store.
  useData: () => missionTimerFixtures.runningScience
})
