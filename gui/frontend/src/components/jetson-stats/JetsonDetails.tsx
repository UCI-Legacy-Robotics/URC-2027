import { DataField } from '@renderer/components/ui/DataField'
import { gib } from '@renderer/lib/format'
import { DetailHeader } from '@renderer/components/ui/DetailHeader'
import { DetailSection, HeaderField } from '@renderer/components/ui/DetailSection'
import { FreshnessPill } from '@renderer/components/ui/FreshnessPill'
import { ProgressBar } from '@renderer/components/ui/ProgressBar'
import { RingGauge } from '@renderer/components/ui/RingGauge'
import { StaleDim } from '@renderer/components/ui/StaleDim'
import { Uptime } from '@renderer/components/ui/Uptime'
import { UsageBar } from '@renderer/components/ui/UsageBar'
import { TimeSeriesChart, type ChartSpec } from '@renderer/components/ui/TimeSeriesChart'
import { DialogContent } from '@renderer/components/ui/dialog'
import { historyMs } from '@renderer/data/telemetry'
import type { JetsonSample, JetsonStats } from '@renderer/data/telemetryTypes'
import type { JetsonStatsData } from './JetsonStats'
import { statsFreshness, tjTone } from './format'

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
  const freshness = statsFreshness(data)
  return (
    <DialogContent className="max-w-4xl">
      <DetailHeader
        title="Jetson"
        actions={<FreshnessPill freshness={freshness} ageMs={data?.ageMs} />}
      >
        {stats && (
          <>
            <HeaderField label="Mode">{stats.nvpmodel || 'unknown'}</HeaderField>
            <HeaderField label="Clocks">{stats.jetsonClocks ? 'on' : 'off'}</HeaderField>
            <HeaderField label="Uptime">
              <Uptime key={stats.uptimeS} seconds={stats.uptimeS} running={freshness === 'live'} />
            </HeaderField>
          </>
        )}
      </DetailHeader>

      <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-3">
        {stats && (
          <StaleDim stale={freshness === 'stale'} className="grid grid-cols-2 gap-x-6 gap-y-4">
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
          </StaleDim>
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
