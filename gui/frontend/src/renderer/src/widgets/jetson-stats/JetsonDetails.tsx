import { cn } from 'cn'
import { DataField } from '@renderer/components/DataField'
import { formatAge } from '@renderer/components/format'
import { ProgressBar } from '@renderer/components/ProgressBar'
import { RingGauge } from '@renderer/components/RingGauge'
import { StatusPill } from '@renderer/components/StatusPill'
import { TimeSeriesChart, type ChartSpec } from '@renderer/components/TimeSeriesChart'
import { DialogContent, DialogDescription, DialogTitle } from '@renderer/components/ui/dialog'
import { historyMs } from '@renderer/data/telemetry'
import type { JetsonSample, JetsonStats, JetsonStatsData } from './data'
import { gib, isStale, tjTone } from './format'
import { Uptime } from './Uptime'

// Zoom floors: a steady value draws as a calm line, a real change still fills the graph.
const charts: ChartSpec<JetsonSample>[] = [
  {
    title: 'RAM',
    unit: 'GiB',
    digits: 2,
    minSpan: 0.25,
    smoothSeconds: 5,
    lines: [{ label: 'used', value: (s) => gib(s.stats.ramUsedMiB), color: 'ok' }]
  },
  {
    title: 'Junction temp',
    unit: '°C',
    digits: 1,
    minSpan: 2,
    smoothSeconds: 5,
    lines: [{ label: 'TJ', value: (s) => s.stats.tjTempC, color: 'caution' }]
  },
  {
    title: 'Power',
    unit: 'W',
    digits: 2,
    minSpan: 1,
    smoothSeconds: 5,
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

function Usage({
  label,
  usedMiB,
  totalMiB
}: {
  label: string
  usedMiB: number
  totalMiB: number
}): React.JSX.Element {
  const none = totalMiB === 0
  return (
    <div className="min-w-0">
      <div className="flex items-baseline gap-2 text-xs">
        <span className="tracking-wider text-fg-muted uppercase">{label}</span>
        <span className="ml-auto font-mono text-fg">
          {none ? 'none' : `${gib(usedMiB).toFixed(1)} / ${gib(totalMiB).toFixed(1)} GiB`}
        </span>
      </div>
      <ProgressBar percent={none ? null : (100 * usedMiB) / totalMiB} className="mt-1" />
    </div>
  )
}

function Section({
  title,
  children
}: {
  title: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-xs tracking-wider text-fg-muted uppercase">{title}</h3>
      {children}
    </section>
  )
}

function HeaderField({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="tracking-wider uppercase">{label}</span>
      <span className="font-mono text-fg-strong">{children}</span>
    </span>
  )
}

/** The Jetson detail modal: every value plus the last 5 minutes as graphs. */
export function JetsonDetails({ data }: { data: JetsonStatsData | undefined }): React.JSX.Element {
  const stats = data?.stats
  const stale = isStale(data)
  return (
    <DialogContent>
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
            <Section title="Load">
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
            </Section>

            <Section title="Temperatures and fan">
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
            </Section>

            <Section title="Memory">
              <Usage label="RAM" usedMiB={stats.ramUsedMiB} totalMiB={stats.ramTotalMiB} />
            </Section>

            <Section title="Storage">
              <Usage label="Disk" usedMiB={stats.diskUsedMiB} totalMiB={stats.diskTotalMiB} />
            </Section>
          </div>
        )}

        <Section title="Last 5 minutes">
          <div className="grid grid-cols-3 gap-2">
            {charts.map((spec) => (
              <TimeSeriesChart
                key={spec.title}
                spec={spec}
                samples={data?.history ?? []}
                time={sampleTime}
                windowSeconds={windowSeconds}
                syncKey="jetson-stats"
                className="h-32 bg-bg"
              />
            ))}
          </div>
        </Section>
      </div>
    </DialogContent>
  )
}
