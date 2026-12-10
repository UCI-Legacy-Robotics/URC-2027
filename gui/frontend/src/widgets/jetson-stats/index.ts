import { defineWidget } from '@renderer/core/registry'
import { useTelemetry } from '@renderer/data/telemetry'
import type { JetsonStatsData } from './data'
import { JetsonStatsPanel } from './JetsonStats'

function useJetsonStatsData(): JetsonStatsData {
  const { jetsonStats, jetsonHistory, link, updatedAt } = useTelemetry()
  return {
    stats: jetsonStats?.data,
    ageMs: jetsonStats ? Math.max(0, updatedAt - jetsonStats.receivedAt) : undefined,
    link: link?.state,
    history: jetsonHistory
  }
}

export default defineWidget<JetsonStatsData>({
  id: 'jetson-stats',
  title: 'Jetson',
  screen: 'main',
  area: 'left',
  order: 10,
  component: JetsonStatsPanel,
  useData: useJetsonStatsData
})
