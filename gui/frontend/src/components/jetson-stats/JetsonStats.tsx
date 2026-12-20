import { DataField } from '@renderer/components/ui/DataField'
import { DetailsTrigger } from '@renderer/components/ui/DetailsTrigger'
import { FreshnessPill } from '@renderer/components/ui/FreshnessPill'
import { RingGauge } from '@renderer/components/ui/RingGauge'
import { SectionHeader } from '@renderer/components/ui/SectionHeader'
import { StaleDim } from '@renderer/components/ui/StaleDim'
import { UsageBar } from '@renderer/components/ui/UsageBar'
import { Dialog } from '@renderer/components/ui/dialog'
import { useTelemetry } from '@renderer/data/telemetry'
import type { JetsonSample, JetsonStats as Stats, LinkState } from '@renderer/data/telemetryTypes'
import { ageSince } from '@renderer/lib/freshness'
import { statsFreshness, tjTone } from './format'
import { JetsonDetails } from './JetsonDetails'

export interface JetsonStatsData {
  /** The latest stats. Missing until the first arrives. */
  stats?: Stats
  /** Age of `stats`, ms. */
  ageMs?: number
  /** Health of the telemetry link the stats come over; they're stale unless `ok`. */
  link?: LinkState
  /** The last minute of stats, oldest first, about one per second. */
  history: JetsonSample[]
}

/**
 * The rover Jetson at a glance: CPU and GPU load, junction temperature, power and RAM.
 * DETAILS opens every value with graphs of the last minute. Read-only: sends no commands.
 */
export function JetsonStatsPanel({
  data
}: {
  data: JetsonStatsData | undefined
}): React.JSX.Element {
  const stats = data?.stats
  const freshness = statsFreshness(data)

  return (
    <section>
      <Dialog>
        <SectionHeader
          title="Jetson"
          actions={
            <>
              <FreshnessPill freshness={freshness} ageMs={data?.ageMs} />
              <DetailsTrigger />
            </>
          }
        />
        <JetsonDetails data={data} />
      </Dialog>

      <StaleDim stale={freshness === 'stale'} className="flex flex-col gap-3 p-2">
        <div className="grid grid-cols-4 items-center gap-2">
          <RingGauge label="CPU" percent={stats?.cpuPercent} />
          <RingGauge label="GPU" percent={stats?.gpuPercent} />
          <DataField
            label="TJ"
            value={stats?.tjTempC?.toFixed(1)}
            unit="°C"
            tone={tjTone(stats?.tjTempC ?? null)}
          />
          <DataField label="Power" value={stats?.powerW?.toFixed(1)} unit="W" />
        </div>
        <UsageBar label="RAM" usedMiB={stats?.ramUsedMiB} totalMiB={stats?.ramTotalMiB} />
      </StaleDim>
    </section>
  )
}

function useJetsonStatsData(): JetsonStatsData {
  const { jetsonStats, jetsonHistory, link, updatedAt } = useTelemetry()
  return {
    stats: jetsonStats?.data,
    ageMs: ageSince(jetsonStats?.receivedAt, updatedAt),
    link: link?.state,
    history: jetsonHistory
  }
}

/** `JetsonStatsPanel` fed from the telemetry store. */
export function JetsonStats(): React.JSX.Element {
  return <JetsonStatsPanel data={useJetsonStatsData()} />
}
