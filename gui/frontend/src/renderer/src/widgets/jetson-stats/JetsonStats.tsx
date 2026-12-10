import { cn } from 'cn'
import type { WidgetProps } from '@renderer/app/registry'
import { DataField } from '@renderer/components/DataField'
import { formatAge } from '@renderer/components/format'
import { ProgressBar } from '@renderer/components/ProgressBar'
import { RingGauge } from '@renderer/components/RingGauge'
import { SectionHeader } from '@renderer/components/SectionHeader'
import { StatusPill } from '@renderer/components/StatusPill'
import { Dialog, DialogTrigger } from '@renderer/components/ui/dialog'
import type { JetsonStatsData } from './data'
import { gib, isStale, tjTone } from './format'
import { JetsonDetails } from './JetsonDetails'

/**
 * The rover Jetson at a glance: CPU and GPU load, junction temperature, power and RAM.
 * DETAILS opens every value with graphs of the last minute. Read-only: sends no commands.
 */
export function JetsonStatsPanel({ data }: WidgetProps<JetsonStatsData>): React.JSX.Element {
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
