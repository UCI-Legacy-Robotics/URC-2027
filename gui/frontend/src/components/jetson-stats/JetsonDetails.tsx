import { cn } from 'cn'
import { DataField } from '@renderer/components/ui/DataField'
import { formatAge, gib } from '@renderer/lib/format'
import { DetailSection, HeaderField } from '@renderer/components/ui/DetailSection'
import { ProgressBar } from '@renderer/components/ui/ProgressBar'
import { RingGauge } from '@renderer/components/ui/RingGauge'
import { StatusPill } from '@renderer/components/ui/StatusPill'
import { Uptime } from '@renderer/components/ui/Uptime'
import { UsageBar } from '@renderer/components/ui/UsageBar'
import { TimeSeriesChart, type ChartSpec } from '@renderer/components/ui/TimeSeriesChart'
import { DialogContent, DialogDescription, DialogTitle } from '@renderer/components/ui/dialog'
import { historyMs } from '@renderer/data/telemetry'
import type { JetsonSample, JetsonStats } from '@renderer/data/telemetryTypes'
import type { JetsonStatsData } from './JetsonStats'
import { isStale, tjTone } from './format'

const charts: ChartSpec<JetsonSample>[] = [
  {
    title: 'RAM',
    unit: 'GiB',
    digits: 2,
    minSpan: 0.05,
    lines: [{ label: 'used', value: (s) => gib(s.stats.ramUsedMiB), color: 'ok' }]
  },
  {
    title: 'Junction temp',
    unit: '°C',
    digits: 1,
    minSpan: 0.5,
    lines: [{ label: 'TJ', value: (s) => s.stats.tjTempC, color: 'caution' }]
  },
  {
    title: 'Power',
    unit: 'W',
    digits: 2,
    minSpan: 0.2,
    lines: [{ label: 'total', value: (s) => s.stats.powerW, color: 'fg-strong' }]
  }
]

/** The graphs show all the history the store keeps. */
const windowSeconds = historyMs / 1000

function sampleTime(sample: JetsonSample): number {
  return sample.receivedAt / 1000
}

/** Cores up to the last one the Jetson reports; slots past it don't exist on this module. */
function reportedCores(stats: JetsonStats): (number | null)[] {
  const last = stats.cpuCorePercent.findLastIndex((p) => p !== null)
  return stats.cpuCorePercent.slice(0, last + 1)
}

/** The Jetson detail modal: every value plus the last minute as graphs. */
export function JetsonDetails({ data }: { data: JetsonStatsData | undefined }): React.JSX.Element {
  const stats = data?.stats
  const stale = isStale(data)
  return (
    <DialogContent className="max-w-4xl">
      <div className="flex h-8 items-center gap-4 border-b border-border pr-12 pl-3">
        <DialogTitle>Jetson</DialogTitle>
        <DialogDescription asChild>
          <div className="flex min-w-0 items-baseline gap-4">
            {stats ? (
              <>
                <HeaderField label="Mode">{stats.nvpmodel || 'unknown'}</HeaderField>
                <HeaderField label="Clocks">{stats.jetsonClocks ? 'on' : 'off'}</HeaderField>
                <HeaderField label="Uptime">
                  <Uptime key={stats.uptimeS} seconds={stats.uptimeS} running={!stale} />
                </HeaderField>
              </>
            ) : (
              'No data from the rover yet'
            )}
          </div>
        </DialogDescription>
        {stale && data?.ageMs !== undefined && (
          <StatusPill tone="caution" className="ml-auto">
            Stale {formatAge(data.ageMs)}
          </StatusPill>
        )}
      </div>

      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-3">
        {stats && (
          <div className={cn('grid grid-cols-2 gap-x-6 gap-y-4', stale && 'opacity-50')}>
            <DetailSection title="Load">
              <div className="flex items-start gap-4">
                <div className="flex gap-3">
                  <RingGauge label="CPU" percent={stats.cpuPercent} />
                  <RingGauge label="GPU" percent={stats.gpuPercent} />
                </div>
                <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-1.5">
                  {reportedCores(stats).map((percent, core) => (
                    <div key={core} className="flex items-center gap-1.5 font-mono text-xs">
                      <span className="w-3 text-fg-muted">{core}</span>
                      <span className="w-9 text-right text-fg">
                        {percent === null ? 'off' : `${percent} %`}
                      </span>
                      <ProgressBar percent={percent} className="flex-1" />
                    </div>
                  ))}
                </div>
              </div>
            </DetailSection>

            <DetailSection title="Temperatures and fan">
              <div className="grid grid-cols-4 items-center gap-2">
                <DataField label="CPU" value={stats.cpuTempC?.toFixed(1)} unit="°C" />
                <DataField label="GPU" value={stats.gpuTempC?.toFixed(1)} unit="°C" />
                <DataField
                  label="TJ"
                  value={stats.tjTempC?.toFixed(1)}
                  unit="°C"
                  tone={tjTone(stats.tjTempC)}
                />
                <RingGauge label="Fan" percent={stats.fanPercent} />
              </div>
            </DetailSection>

            <DetailSection title="Memory">
              <UsageBar label="RAM" usedMiB={stats.ramUsedMiB} totalMiB={stats.ramTotalMiB} />
            </DetailSection>

            <DetailSection title="Storage">
              <UsageBar label="Disk" usedMiB={stats.diskUsedMiB} totalMiB={stats.diskTotalMiB} />
            </DetailSection>
          </div>
        )}

        <DetailSection title="Last minute">
          <div className="grid grid-cols-2 gap-2">
            {charts.map((spec) => (
              <TimeSeriesChart
                key={spec.title}
                spec={spec}
                samples={data?.history ?? []}
                time={sampleTime}
                windowSeconds={windowSeconds}
                syncKey="jetson-stats"
                className="aspect-video border border-border bg-panel"
              />
            ))}
          </div>
        </DetailSection>
      </div>
    </DialogContent>
  )
}
