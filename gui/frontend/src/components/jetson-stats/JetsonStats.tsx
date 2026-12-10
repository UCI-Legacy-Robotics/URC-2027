import { cn } from 'cn'
import { DataField } from '@renderer/components/ui/DataField'
import { formatAge } from '@renderer/lib/format'
import { ProgressBar } from '@renderer/components/ui/ProgressBar'
import { RingGauge } from '@renderer/components/ui/RingGauge'
import { SectionHeader } from '@renderer/components/ui/SectionHeader'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { Dialog, DialogTrigger } from '@renderer/components/ui/dialog'
import { useTelemetry } from '@renderer/data/telemetry'
import type { JetsonSample, JetsonStats as Stats, LinkState } from '@renderer/data/telemetryTypes'
import { gib, isStale, tjTone } from './format'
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
  const stale = isStale(data)

  return (
    <section>
      <Dialog>
        <SectionHeader
          title="Jetson"
          actions={
            <>
              {stale && data?.ageMs !== undefined && (
                <StatusPill tone="caution">Stale {formatAge(data.ageMs)}</StatusPill>
              )}
              <DialogTrigger className="px-1 text-xs tracking-wider text-fg-muted uppercase hover:text-fg-strong focus-visible:text-primary focus-visible:outline-none">
                Details
              </DialogTrigger>
            </>
          }
        />
        <JetsonDetails data={data} />
      </Dialog>

      <div className={cn('flex flex-col gap-3 p-2', stale && 'opacity-50')}>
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
        <div>
          <div className="flex items-baseline gap-2 text-xs">
            <span className="tracking-wider text-fg-muted uppercase">RAM</span>
            <span className="ml-auto font-mono text-fg">
              {stats
                ? `${gib(stats.ramUsedMiB).toFixed(1)} / ${gib(stats.ramTotalMiB).toFixed(1)} GiB`
                : '—'}
            </span>
          </div>
          <ProgressBar
            percent={
              stats && stats.ramTotalMiB > 0 ? (100 * stats.ramUsedMiB) / stats.ramTotalMiB : null
            }
            className="mt-1"
          />
        </div>
      </div>
    </section>
  )
}

function useJetsonStatsData(): JetsonStatsData {
  const { jetsonStats, jetsonHistory, link, updatedAt } = useTelemetry()
  return {
    stats: jetsonStats?.data,
    ageMs: jetsonStats ? Math.max(0, updatedAt - jetsonStats.receivedAt) : undefined,
    link: link?.state,
    history: jetsonHistory
  }
}

/** `JetsonStatsPanel` fed from the telemetry store. */
export function JetsonStats(): React.JSX.Element {
  return <JetsonStatsPanel data={useJetsonStatsData()} />
}
